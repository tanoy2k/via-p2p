import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { MessageHistory } from '../core/history.js';
import { readSyndicatedSocialEmbed } from '../core/social-syndication.js';

test('SQLite history persists, scopes, edits and removes indexed messages', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'via-fts-'));
  const file = path.join(dir, 'history.sqlite');
  let h = new MessageHistory(file);
  t.after(() => { h.close(); fs.rmSync(dir, { recursive: true }); });
  const m = { id: 'a', text: 'Córdoba y programación', direct: true, peerId: 'foo' };
  const rows = [m, { id: 'b', groupId: 'foo', text: m.text }, { id: 'c', channelId: 'lab', file: { name: 'roadmap.pdf' } }];
  h.sync(rows);
  h.close();
  h = new MessageHistory(file);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(h.search('foo', 'prog cordoba'), ['a']);
  assert.deepEqual(h.search('group:foo', 'cord'), ['b']);
  assert.deepEqual(h.search('lab', 'road'), ['c']);
  assert.deepEqual(h.search('lab', '" OR ***'), []);
  m.text = 'Editado';
  h.sync([m]);
  assert.deepEqual(h.search('foo', 'cordoba'), []);
  assert.deepEqual(h.search('foo', 'edit'), ['a']);
  assert.deepEqual(h.search('group:foo', 'cord'), []);
  assert.throws(() => h.sync([{ ...m, text:'perdido' }, { id: 'err', n: 2n }]));
  assert.deepEqual(h.search('foo', 'edit'), ['a']);
});

test('X retries cached text only, and leaves other sites and complete previews alone', () => {
  const src = fs.readFileSync('renderer/v2/v2.js','utf8');
  const needs = vm.runInNewContext(src.slice(src.indexOf('function needsFeedPreview'),src.indexOf('function pumpHydrateQueue'))+';needsFeedPreview');
  const link = { url: 'https://x.com/example/status/1', _hydrated:true };
  assert.ok(needs(link));
  assert.ok(!needs({...link, image:'thumb'}));
  assert.ok(!needs({...link, slides:[{}]}));
  assert.ok(!needs({...link, url:'https://x.com.example.org/'}));
});

test('X denied syndication uses the numeric ID and filters external media', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (calls.length === 1) return new Response(null, {status:403});
    return Response.json({tweet:{text:'prueba', media:{all:[
      {type:'video',url:'https://video.twimg.com/test.mp4',thumbnail_url:'https://pbs.twimg.com/media/thumb.jpg'},
      {type:'photo',url:'https://example.org/not-allowed.jpg'}
    ]}}});
  });
  const data = await readSyndicatedSocialEmbed('https://x.com/example/status/12345?secret=x');
  assert.equal(calls[1],'https://api.fxtwitter.com/status/12345');
  assert.equal(data.pictures.length,1);
  assert.equal(data.slides.length,1);
  assert.equal(data.slides[0].kind,'video');
  assert.equal(data.text,'prueba');
});
