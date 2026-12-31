import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Diagnostics } from '../core/diagnostics.js';
import { MediaCache } from '../core/media-cache.js';

test('Diagnostics records anonymized events, redacts secrets, persists ring buffer, and clears', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-diag-'));
  try {
    const d1 = new Diagnostics(dir, { appVersion: '0.11.0' });
    d1.record({
      level: 'error',
      category: 'media-proxy',
      event: 'upstream_error',
      host: 'https://scontent.cdninstagram.com/v/t51/foo.jpg?token=SUPERSECRET',
      code: 403,
      detail: 'Failed with token=abc12345 on https://instagram.com/reel/XYZ/?secret=999',
    });
    d1.flushSync();

    const d2 = new Diagnostics(dir, { appVersion: '0.11.0' });
    const rep = d2.getReport({ optIn: true });
    assert.equal(rep.schema, 'via.diagnostics/1');
    assert.equal(rep.optIn, true);
    assert.equal(rep.summary.total, 1);
    assert.equal(rep.summary.errors, 1);
    assert.equal(rep.events[0].host, 'scontent.cdninstagram.com');
    assert.ok(!rep.events[0].detail.includes('abc12345'));
    assert.ok(!rep.events[0].detail.includes('999'));

    d2.clear();
    assert.equal(d2.getReport().summary.total, 0);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('MediaCache invalidates expired IG oe= CDN signatures and cleans escaped related thumbs', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'via-mc-oe-'));
  try {
    const mc = new MediaCache(dir);
    // Past hex timestamp (oe=60000000 => year 2021)
    mc.savePreview('https://www.instagram.com/reel/EXPIRED123/', {
      url: 'https://www.instagram.com/reel/EXPIRED123/',
      title: 'Expired reel',
      videoUrl: 'https://scontent.cdninstagram.com/v/video.mp4?oe=60000000',
    });
    assert.equal(mc.getPreview('https://www.instagram.com/reel/EXPIRED123/'), null);

    // Future hex timestamp (oe=7fffffff => year 2038) with escaped thumb
    mc.savePreview('https://www.instagram.com/reel/VALID123/', {
      url: 'https://www.instagram.com/reel/VALID123/',
      title: 'Valid reel',
      image: 'https://scontent.cdninstagram.com/v/cover.jpg?oe=7fffffff',
      related: [
        { url: 'https://www.instagram.com/reel/R1/', thumb: 'https://scontent.cdninstagram.com/v/t.jpg?k=a\\%3D&oe=7fffffff' },
      ],
    });
    const hit = mc.getPreview('https://www.instagram.com/reel/VALID123/');
    assert.ok(hit);
    assert.equal(hit.related[0].thumb.includes('\\'), false);
    assert.ok(hit.related[0].thumb.includes('%3D'));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('legacy nested images cross read boundaries, deduplicate and survive reopening', async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'via-cache-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const original=Buffer.alloc(800000,127);
  const src='data:image/png;base64,'+original.toString('base64');
  const title='á'.repeat(262140)+' 👋';
  const key='https://example.org/';
  const cache=new MediaCache(dir,{deferPreviews:true});
  await fs.writeFile(cache.indexFile,JSON.stringify({[key]:{title,media:[{src}],reader:{related:[{thumb:src}]}}}));
  const hit=cache.getPreview(key);
  assert.equal(hit.title,title);
  const url=hit.media[0].src;
  assert.equal(hit.reader.related[0].thumb,url);
  assert.deepEqual(await fs.readFile(cache.getThumbPath(path.basename(url))),original);
  assert.equal((await fs.readdir(cache.thumbsDir)).length,1);
  const payload={title:'Test',reader:{avatar:src},description:src};
  const saved=cache.savePreview(key,payload);
  assert.equal(payload.reader.avatar,src);
  assert.equal(saved.reader.avatar,url);
  assert.equal(saved.description,src);
  cache.close();
  const reopened=new MediaCache(dir);
  assert.equal(reopened.getPreview(key).media[0].src,url);
  reopened.close();
});
