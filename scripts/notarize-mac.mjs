import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

/**
 * electron-builder afterSign hook for macOS notarization via `xcrun notarytool`.
 * Automatically activates when APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD, and APPLE_TEAM_ID
 * are present in the environment; cleanly skips in local unsigned development builds.
 */
export default async function notarizeMac(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appleId = process.env.APPLE_ID || '';
  const password = process.env.APPLE_APP_SPECIFIC_PASSWORD || '';
  const teamId = process.env.APPLE_TEAM_ID || '';
  if (!appleId || !password || !teamId) {
    console.log('[notarize-mac] Saltando notarización (faltan APPLE_ID / APPLE_APP_SPECIFIC_PASSWORD / APPLE_TEAM_ID).');
    return;
  }
  const appName = context.packager.appInfo.productFilename;
  const appPath = path.join(context.appOutDir, `${appName}.app`);
  const zipPath = path.join(context.appOutDir, `${appName}-notarize.zip`);
  console.log(`[notarize-mac] Notarizando ${appPath} con Apple Notary Service…`);
  await exec('ditto', ['-c', '-k', '--keepParent', appPath, zipPath]);
  await exec('xcrun', [
    'notarytool', 'submit', zipPath,
    '--apple-id', appleId,
    '--password', password,
    '--team-id', teamId,
    '--wait',
  ]);
  await exec('xcrun', ['stapler', 'staple', appPath]);
  console.log(`[notarize-mac] Notarización y staple completados para ${appName}.app.`);
}
