// The call lifecycle on Android (CallLifecycle.java): a call answered here is never rung again by a late pulse, a
// message about another call id never ends the live call, a late reject never ends an answered call, and every end is
// one content-free log line. Pure Java, run in the harness; no emulator.
import { spawn } from 'node:child_process'; import readline from 'node:readline';
const [CP] = process.argv.slice(2);
const java = spawn((process.env.JAVA_HOME ? `${process.env.JAVA_HOME}/bin/java` : 'java'), ['-cp', CP, 'app.via.android.Harness']);
const rl = readline.createInterface({ input: java.stdout }); const waiting = [];
rl.on('line', l => waiting.shift()(JSON.parse(l))); java.stderr.on('data', d => process.stderr.write(d));
const call = (cmd, x = {}) => new Promise(r => { waiting.push(r); java.stdin.write(JSON.stringify({ cmd, ...x }) + '\n'); });
const J = async (cmd, x) => { const r = await call(cmd, x); if (r.error) throw new Error(`java ${cmd}: ${r.error}`); return r.v; };
let pass = 0, failN = 0;
const ok = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); cond ? pass++ : failN++; };
const A = 'call_1700000000001', B = 'call_1700000000002';
try {
  // Ring pulses. The device bug: answering cleared the ringing id, so the next pulse rang again and re-armed 50 s.
  ok('a pulse of the call answered here does not ring again (no tone, timer or notification)',
    await J('ringPulse', { callId: A, ringingCallId: A, activeCallId: '', timerArmed: true, answeredId: A }) === 'answered');
  ok('...even after the ringing id was cleared and the timer is gone',
    await J('ringPulse', { callId: A, ringingCallId: '', activeCallId: '', timerArmed: false, answeredId: A }) === 'answered');
  ok('a pulse of the call still ringing is a repeat',
    await J('ringPulse', { callId: A, ringingCallId: A, activeCallId: A, timerArmed: true, answeredId: '' }) === 'repeat');
  ok('another call rings as new while one is answered',
    await J('ringPulse', { callId: B, ringingCallId: A, activeCallId: '', timerArmed: true, answeredId: A }) === 'new');
  ok('a ring with no id never matches the answered mark',
    await J('ringPulse', { callId: '', ringingCallId: '', activeCallId: '', timerArmed: false, answeredId: '' }) === 'new');

  // The answered mark expires if the call never goes live.
  ok('answered mark holds within 60 s', await J('answeredId', { id: A, at: 1000, now: 1000 + 59_000 }) === A);
  ok('answered mark expires after 60 s', await J('answeredId', { id: A, at: 1000, now: 1000 + 60_000 }) === '');
  ok('no mark, no id', await J('answeredId', { id: '', at: 1000, now: 1000 }) === '');

  // Native ring timeout.
  let t = await J('ringTimeout', { callId: A, activeCallId: A, answeredId: '', live: false });
  ok('an unanswered ring times out and tells the screen', t.stops && t.tellsScreen);
  t = await J('ringTimeout', { callId: A, activeCallId: A, answeredId: A, live: false });
  ok('a ring answered here never times out into a hangup', !t.stops && !t.tellsScreen);
  t = await J('ringTimeout', { callId: A, activeCallId: '', answeredId: '', live: false });
  ok('a ring that stopped does nothing at its timeout', !t.stops && !t.tellsScreen);
  t = await J('ringTimeout', { callId: B, activeCallId: B, answeredId: '', live: true });
  ok('a second ring during a live call stops ringing but never tells the screen', t.stops && !t.tellsScreen);

  const fx = (x) => J('signalEffect', { ringingId: '', live: false, liveId: '', outgoing: false, connected: false, answeredId: '', ...x });
  // Id-scoped hangups.
  let e = await fx({ type: 'hangup', callId: B, live: true, liveId: A, connected: true });
  ok('a hangup for another call id is ignored while a call is live', !e.endsLive && !e.endsRing && !e.stopsRing && e.reason === '');
  for (const type of ['cancel', 'hangup', 'reject']) {
    e = await fx({ type, callId: B, live: false });
    ok(`a ${type} while nothing rings does nothing (no id-less hangup)`, !e.stopsRing && !e.endsRing && !e.endsLive);
    e = await fx({ type, callId: B, live: true, liveId: A, outgoing: true });
    ok(`a ${type} for another call id never ends the live call`, !e.endsLive && !e.endsRing);
  }
  e = await fx({ type: 'hangup', callId: '', live: true, liveId: A, connected: true });
  ok('a hangup with no id does not end a live call whose id is known', !e.endsLive);
  e = await fx({ type: 'hangup', callId: '', live: true, liveId: '', connected: true });
  ok('a hangup with no id ends a live call whose id is unknown too (older peers)', e.endsLive && e.reason === 'remote-hangup');
  e = await fx({ type: 'hangup', callId: A, live: true, liveId: A, connected: true });
  ok('a hangup of the live call ends it', e.endsLive && e.reason === 'remote-hangup');
  e = await fx({ type: 'cancel', callId: A, ringingId: A });
  ok('a cancel of the ringing call stops it and tells the screen', e.stopsRing && e.endsRing && !e.endsLive && e.reason === 'remote-cancel');
  e = await fx({ type: 'cancel', callId: B, ringingId: A });
  ok('a cancel of another call leaves the ring alone', !e.stopsRing && !e.endsRing);
  e = await fx({ type: 'answer', callId: A, ringingId: A });
  ok('answered on another device: the ring stops, nothing ends', e.stopsRing && !e.endsRing && !e.endsLive && e.reason === '');
  e = await fx({ type: 'cancel', callId: A, answeredId: A });
  ok('the caller gives up on a call answered here but not live yet: the screen ends it', e.endsRing && e.clearsAnswered && e.reason === 'remote-cancel');

  // Late rejects.
  e = await fx({ type: 'reject', callId: A, answeredId: A });
  ok('a late reject of a call answered here (not live yet) is ignored', !e.stopsRing && !e.endsRing && !e.endsLive && !e.clearsAnswered);
  e = await fx({ type: 'reject', callId: A, live: true, liveId: A, outgoing: false, connected: false, answeredId: A });
  ok('a late reject of an answered call that is connecting is ignored', !e.endsLive && !e.endsRing);
  e = await fx({ type: 'reject', callId: A, live: true, liveId: A, outgoing: false, connected: true });
  ok('a late reject of a live incoming call is ignored', !e.endsLive);
  e = await fx({ type: 'reject', callId: A, live: true, liveId: A, outgoing: true, connected: true });
  ok('a reject of an outgoing call already connected is ignored', !e.endsLive);
  e = await fx({ type: 'reject', callId: A, live: true, liveId: A, outgoing: true, connected: false });
  ok('a reject of an outgoing call still ringing ends it', e.endsLive && e.reason === 'remote-reject');

  // The log line: an allowed reason and a clean id, never a name or SDP.
  ok('end line', await J('endLine', { reason: 'watchdog', callId: A }) === `Call end: watchdog ${A}`);
  for (const r of ['watchdog', 'ice-lost', 'native-ring-timeout', 'remote-hangup', 'remote-cancel', 'remote-reject', 'local-hangup', 'local-decline', 'other']) {
    ok(`end reason ${r}`, await J('endLine', { reason: r, callId: A }) === `Call end: ${r} ${A}`);
  }
  ok('an unknown reason is "other"', await J('endLine', { reason: 'Carla hung up', callId: A }) === `Call end: other ${A}`);
  ok('no reason, no id', await J('endLine', {}) === 'Call end: other -');
  const dirty = await J('endLine', { reason: 'remote-hangup', callId: 'call_1 Carla v=0\r\no=- 1 IN IP4 10.0.0.1' + 'x'.repeat(100) });
  ok(`the id keeps only [A-Za-z0-9_-], at most 64 (${JSON.stringify(dirty).slice(0, 40)}…)`, /^Call end: remote-hangup [A-Za-z0-9_-]{1,64}$/.test(dirty) && !dirty.includes(' Carla'));
} catch (e) { ok('exception ' + e.stack, false); }
console.log(`\n${pass} passed, ${failN} failed`); if (failN) process.exitCode = 1;
java.stdin.end();
