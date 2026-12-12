import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../renderer/v2/v2.js', import.meta.url), 'utf8');
const grab = (startMarker, endMarker) => {
  const a = src.indexOf(startMarker);
  const b = src.indexOf(endMarker, a);
  assert.ok(a >= 0 && b > a, `no se encontró ${startMarker}`);
  return src.slice(a, b);
};
const code = `${grab('function esc(', '\n}\n')}\n}\n${grab('function formatMessageMarkdown(', '\nconst agentThinkingByPeer')}\nreturn formatMessageMarkdown;`;
const md = new Function(code)();

test('markdown: títulos, énfasis y párrafos', () => {
  const html = md('## Título\n\nHola **mundo** y *cursiva* con ~~tachado~~');
  assert.match(html, /<div class="v2-md-h v2-md-h2">Título<\/div>/);
  assert.match(html, /<strong>mundo<\/strong>/);
  assert.match(html, /<em>cursiva<\/em>/);
  assert.match(html, /<del>tachado<\/del>/);
});

test('markdown: listas, citas, separador y tabla', () => {
  assert.match(md('- uno\n- dos'), /<ul class="v2-md-list"><li>uno<\/li><li>dos<\/li><\/ul>/);
  assert.match(md('1. a\n2. b'), /<ol class="v2-md-list" start="1"><li>a<\/li><li>b<\/li><\/ol>/);
  assert.match(md('> cita'), /<blockquote class="v2-md-quote">cita<\/blockquote>/);
  assert.match(md('---'), /<hr class="v2-md-hr">/);
  const t = md('| A | B |\n|---|---|\n| 1 | 2 |');
  assert.match(t, /<th>A<\/th><th>B<\/th>/);
  assert.match(t, /<td>1<\/td><td>2<\/td>/);
});

test('markdown: Markdown crudo dentro de un bloque de código no se interpreta', () => {
  const html = md('````markdown\n## no es título\n```js\nx\n```\n````');
  assert.match(html, /<pre class="v2-md-pre" data-lang="markdown">/);
  assert.ok(!html.includes('v2-md-h'));
  assert.ok(html.includes('## no es título'));
});

test('markdown: escapa HTML y solo enlaza http(s)', () => {
  const html = md('<img src=x onerror=alert(1)> [x](javascript:alert(1)) [ok](https://via.test/a)');
  assert.ok(!html.includes('<img'));
  assert.ok(!/href="javascript:/i.test(html));
  assert.match(html, /href="https:\/\/via\.test\/a"/);
});
