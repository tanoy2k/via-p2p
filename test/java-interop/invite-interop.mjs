import { spawn } from 'node:child_process'; import readline from 'node:readline';
const [CP] = process.argv.slice(2);
const java = spawn((process.env.JAVA_HOME ? `${process.env.JAVA_HOME}/bin/java` : 'java'), ['-cp', CP, 'app.via.android.InviteHarness']);
const rl = readline.createInterface({ input: java.stdout }); const waiting = [];
rl.on('line', l => waiting.shift()(JSON.parse(l))); java.stderr.on('data', d => process.stderr.write(d));
const J = (cmd, items) => new Promise((res, rej) => { waiting.push(r => r.error ? rej(Error(r.error)) : res(r.v)); java.stdin.write(JSON.stringify({ cmd, items }) + '\n'); });
let pass = 0, failN = 0;
const ok = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); cond ? pass++ : failN++; };
// Node reference (independent: WHATWG URL for https, explicit string rules for via://), same contract as the spec:
// only the two Pages hosts, https, no userinfo/port, path exactly /@nick, nick [a-z0-9._-]{1,32}; via://open/@nick; via://@nick.
const NICK = /^[a-z0-9._-]{1,32}$/i;
function nodeNick(raw) {
  const s = String(raw ?? '').trim();
  if (!s || s.length > 2048) return '';
  if (/^https:/i.test(s)) {
    if (!/^https:\/\//i.test(s)) return '';
    let u; try { u = new URL(s); } catch { return ''; }
    if (u.username || u.password || u.port) return '';
    if (!['via-p2p.pages.dev', 'via-p2p-staging.pages.dev'].includes(u.hostname)) return '';
    // The path as written (URL would normalize dot segments / tabs): it must be exactly /@nick.
    const rest = s.slice(s.indexOf('//') + 2); const afterHost = rest.slice(rest.search(/[/?#]|$/));
    const authority = rest.slice(0, rest.length - afterHost.length); if (/[:@]/.test(authority)) return ''; // URL hides a default :443
    const path = afterHost.split(/[?#]/)[0];
    const m = path.match(/^\/@(.+)$/); if (!m || !NICK.test(m[1]) || u.pathname !== path) return '';
    return m[1].toLowerCase();
  }
  if (/^via:\/\//i.test(s)) {
    const body = s.slice(6).split(/[?#]/)[0];
    const m = body.match(/^(?:open\/)?@(.*)$/i);
    if (!m || /^open\//i.test(body) === false && body.toLowerCase().startsWith('open')) return '';
    return m && NICK.test(m[1]) ? m[1].toLowerCase() : '';
  }
  return '';
}
const accept = {
  'https://via-p2p.pages.dev/@bob': 'bob',
  'https://via-p2p-staging.pages.dev/@bob': 'bob',
  '  https://via-p2p.pages.dev/@Ana.It_a-1  ': 'ana.it_a-1',
  'HTTPS://VIA-P2P.PAGES.DEV/@bob': 'bob',
  'https://via-p2p.pages.dev/@bob?utm=x': 'bob',
  'https://via-p2p.pages.dev/@bob#key=AAAA': 'bob',
  'via://open/@bob': 'bob',
  'via://@bob': 'bob',
  'VIA://@Bob#Zm9vYmFy': 'bob',
  'via://open/@a': 'a',
  ['https://via-p2p.pages.dev/@' + 'x'.repeat(32)]: 'x'.repeat(32),
};
const refuse = [
  'http://via-p2p.pages.dev/@bob', 'https://evil.com/@bob', 'https://via-p2p.pages.dev.evil.com/@bob', 'https://evilvia-p2p.pages.dev/@bob',
  'https://x.via-p2p.pages.dev/@bob', 'https://via-p2p.pages.dev/@bob/extra', 'https://via-p2p.pages.dev/@bob/', 'https://via-p2p.pages.dev/x/@bob',
  'https://via-p2p.pages.dev/bob', 'https://via-p2p.pages.dev/@', 'https://via-p2p.pages.dev/@' + 'x'.repeat(33), 'https://via-p2p.pages.dev/@bo%62',
  'https://via-p2p.pages.dev/@bob!', 'https://evil@via-p2p.pages.dev/@bob', 'https://via-p2p.pages.dev@evil.com/@bob', 'https://user:pw@via-p2p.pages.dev/@bob',
  'https://via-p2p.pages.dev:8443/@bob', 'https://via-p2p.pages.dev:443/@bob', 'https://via-p2p.pages.dev/./@bob', 'https://via-p2p.pages.dev/@b\tob',
  'https:/via-p2p.pages.dev/@bob', 'ftp://via-p2p.pages.dev/@bob', 'javascript://via-p2p.pages.dev/@bob', 'fyu://@bob', 'intent://open/@bob#Intent;scheme=via;end',
  'via://open/bob', 'via://open/@bob/x', 'via://pair?host=1.2.3.4', 'via://web-login?code=X', 'via://@', 'via://@bo b', 'via://join?id=x', 'via://user/bob', 'via://bob',
  'via://openx/@bob', '@bob', 'bob', '', 'https://via-p2p.pages.dev/@bob\nhttps://evil.com',
];
const items = [...Object.keys(accept), ...refuse];
const jv = await J('nick', items);
const nv = items.map(nodeNick);
const mism = items.filter((x, i) => jv[i] !== nv[i]).map(x => `${JSON.stringify(x)} java='${jv[items.indexOf(x)]}' node='${nv[items.indexOf(x)]}'`);
ok(`Java InviteLink.nickOf == Node reference on ${items.length} inputs${mism.length ? ': ' + mism.join('; ') : ''}`, mism.length === 0);
ok(`all ${Object.keys(accept).length} valid forms accepted with the right nick (lower case)`, Object.entries(accept).every(([k, v]) => jv[items.indexOf(k)] === v));
const bad = refuse.filter(x => jv[items.indexOf(x)] !== '');
ok(`all ${refuse.length} refusals refused (evil hosts, extra path, userinfo, port, wrong scheme, encoded/long nicks)${bad.length ? ': ' + bad.map(x => JSON.stringify(x)).join(', ') : ''}`, bad.length === 0);
const web = await J('web', ['https://via-p2p.pages.dev/@bob', 'https://via-p2p-staging.pages.dev/@bob', 'via://@bob', 'via://open/@bob', 'https://via-p2p.pages.dev/@bob/x']);
ok('isWebInvite only for the two https hosts', JSON.stringify(web) === JSON.stringify(['true', 'true', 'false', 'false', 'false']));
const urls = await J('url', [['production', 'bob'], ['staging', '@Bob'], ['production', ''], ['x', 'ana.it']]);
ok('passport link: production / staging site, empty without nick', JSON.stringify(urls) === JSON.stringify(['https://via-p2p.pages.dev/@bob', 'https://via-p2p-staging.pages.dev/@bob', '', 'https://via-p2p.pages.dev/@ana.it']));
const round = await J('nick', urls.filter(Boolean));
ok('every passport link parses back to its nick', JSON.stringify(round) === JSON.stringify(['bob', 'bob', 'ana.it']));
const netCases = [
  ['https://via-p2p.pages.dev/@bob', 'production'],
  ['https://via-p2p-staging.pages.dev/@bob', 'canary'],
  ['HTTPS://VIA-P2P-STAGING.PAGES.DEV/@Bob?utm=1', 'canary'],
  ['via://open/@bob?network=canary', 'canary'],
  ['via://open/@bob?network=staging', 'canary'],
  ['via://@bob?net=canary#Zm9v', 'canary'],
  ['via://open/@bob?network=production', 'production'],
  ['via://@bob?network=prod', 'production'],
  ['via://open/@bob', ''],
  ['via://@bob', ''],
  ['via://open/@bob?network=unknown', ''],
  ['https://evil.com/@bob', ''],
];
const nets = await J('network', netCases.map(([u]) => u));
ok('networkOf distinguishes production, canary and legacy unspecified links', JSON.stringify(nets) === JSON.stringify(netCases.map(([, e]) => e)));
console.log(`${pass} passed, ${failN} failed`); java.stdin.end(); process.exit(failN ? 1 : 0);
