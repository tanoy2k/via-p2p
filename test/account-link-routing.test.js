// Easy device linking: where a linking code may start, and where approving can never come from.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const v2 = fs.readFileSync(new URL('../renderer/v2/v2.js', import.meta.url), 'utf8');
const main = fs.readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
const preload = fs.readFileSync(new URL('../app/preload.cjs', import.meta.url), 'utf8');
const body = (src, head) => { const i = src.indexOf(head); assert.ok(i >= 0, head); const j = src.indexOf('\n}\n', i); return src.slice(i, j); };

test('renderer: a scanned account-link code starts the join (with its own confirm); account-join goes to the approve screen', () => {
  const scan = body(v2, 'async function handleScannedQrPayload');
  assert.match(scan, /account-link\/i\.test\(val\)\) \{ void startAccountJoin\(val\)/);
  const joinRoute = scan.slice(scan.indexOf('account-join'), scan.indexOf('account-join') + 400);
  assert.ok(joinRoute.indexOf('accountJoinArmedUntil') < joinRoute.indexOf('startApproveComputer'), 'a computer code counts only when Mis equipos armed the scanner');
  assert.match(v2, /data-v2-link="computer"\]'\)\?\.addEventListener\('click', \(\) => \{ accountJoinArmedUntil = Date\.now\(\) \+ 120000/);
  assert.match(v2, /No es mía → salir/);
  assert.match(v2, /Los chats que ya están en este equipo se quedan acá/);
  assert.match(v2, /quitalo también desde el equipo que tiene la llave/);
  assert.ok(scan.indexOf('account-link') < scan.indexOf('via:\\/\\/pair'), 'account codes are matched before the pairing route');
  assert.match(scan, /versión más nueva de Vía: actualizá Vía/);
});

test('renderer: an OS deep link never starts linking; the PIN screen and both confirms exist', () => {
  const uri = body(v2, 'function handleViaUri');
  assert.match(uri, /account-\(\?:link\|join\)\/i\.test\(uri\)\) \{ showToast\(/);
  assert.ok(!/startAccountJoin|startApproveComputer/.test(uri));
  const join = body(v2, 'async function startAccountJoin');
  assert.ok(join.indexOf("'¿Es TU cuenta?'") < join.indexOf('confirm: true'), 'asks before sending');
  assert.ok(v2.includes("'No se lo pases a nadie: da acceso completo a tu cuenta.'"), 'the share warning is one exact line');
  assert.match(v2, /solo si vos abriste Vía en esa computadora recién/i);
});

test('desktop: approving goes through the main-process system prompt and a one-shot grant; deep links are untouched', () => {
  for (const ch of ['via:account-link:approve', 'via:account-link:approve-join']) {
    const i = main.indexOf(`ipcMain.handle('${ch}'`);
    assert.ok(i > 0, ch);
    const h = main.slice(i, main.indexOf('});', i));
    assert.match(h, /trustedRenderer\(event\)/);
    assert.match(h, /await linkPrompt\(/);
    assert.match(h, /issueGrant\(/);
    assert.ok(h.indexOf('linkPrompt') < h.indexOf('issueGrant'), 'the grant comes after the prompt');
  }
  const prompt = main.slice(main.indexOf('const linkPrompt'), main.indexOf("ipcMain.handle('via:account-link:approve'"));
  assert.match(prompt, /if \(!\(await canSystemAuth\(\)\)\) throw .*Activá una contraseña o Touch ID en esta Mac para sumar equipos/, 'no PIN-only path without system auth');
  assert.ok(!/canSystemAuth\(\)\)\) return/.test(prompt));
  assert.match(preload, /accountLinkApprove:/);
  assert.ok(!/issueGrant/.test(preload), 'the renderer cannot mint grants');
  const deep = body(main, 'function receivePairInvitation');
  assert.ok(!/account-/.test(deep), 'OS deep links do not route account linking');
});

test('Mis equipos: own row for the paste box, readable platforms, "Este equipo", top-level entry in Ajustes', () => {
  const dlg = body(v2, 'async function openMyDevicesDialog');
  assert.ok(dlg.indexOf('${actions}</div>${pasteRow}') > 0, 'the paste box is not squeezed into the buttons row');
  assert.match(dlg, /Este equipo/);
  assert.match(dlg, /d\.self \?/);
  assert.match(dlg, /agregado \$\{deviceDateLabel/);
  const label = new Function(`${body(v2, 'function devicePlatformLabel')}\n}; return devicePlatformLabel;`)();
  assert.deepEqual(['darwin', 'android', 'win32', 'linux', 'web', ''].map(label), ['Mac', 'Android', 'Windows', 'Linux', 'Web', '']);
  const nav = v2.slice(v2.indexOf('<div class="v2-settings-nav-list">'), v2.indexOf('${sections.map(s => `', v2.indexOf('<div class="v2-settings-nav-list">')));
  assert.match(nav, /data-v2-action="my-devices"/);
});
