import { deviceEntry, signDeviceMap } from '../../core/account.js';

// Signs `core`'s account map with these extra device keys, like linking them by QR would.
export async function signOwnDevices(core, nick, pems, version = 1) {
  const a = await core.ensureAccount();
  const self = await deviceEntry({ key: core.me.publicKey, name: 'Este equipo' });
  const others = await Promise.all(pems.map((key, i) => deviceEntry({ key, name: `Equipo ${i + 1}` })));
  const signed = await signDeviceMap({ privateKey: a.privateKey, account: a.account, nick, version, devices: [self, ...others] });
  core.state.account = { ...(core.state.account || {}), signed };
  return signed;
}
