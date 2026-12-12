import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { ANDROID_APPLICATION_ID } from '../core/updates.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const native=path.join(root,'android/app/src/main/jniLibs/arm64-v8a/libcloudflared.so');
// The tunnel is optional: without it the APK offers LAN share links only (android/README.md).
if(!fs.existsSync(native))console.warn('Warning: no tunnel at android/app/src/main/jniLibs/arm64-v8a/libcloudflared.so; this APK will offer LAN share links only. Run npm run android:tunnel to build it.');
const env={...process.env};
const bundledJdk='/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
if(!env.JAVA_HOME&&fs.existsSync(bundledJdk))env.JAVA_HOME=bundledJdk;
if(!env.ANDROID_HOME&&!env.ANDROID_SDK_ROOT&&fs.existsSync(path.join(root,'.android-toolchain/sdk/platforms/android-36')))env.ANDROID_HOME=path.join(root,'.android-toolchain/sdk');
const isRelease = process.argv.includes('--release');
if (isRelease && (!env.VIA_KEYSTORE_PATH || !env.VIA_KEYSTORE_PASSWORD || !env.VIA_KEY_ALIAS || !env.VIA_KEY_PASSWORD)) {
  throw new Error('Faltan variables de firma release: VIA_KEYSTORE_PATH, VIA_KEYSTORE_PASSWORD, VIA_KEY_ALIAS y VIA_KEY_PASSWORD.');
}
const gradleTask = isRelease ? 'assembleProdRelease' : 'assembleProdDebug';
const executable=path.join(root,'android',process.platform==='win32'?'gradlew.bat':'gradlew');
const result=spawnSync(executable,['-p',path.join(root,'android'),gradleTask,'--console=plain'],{env,stdio:'inherit',shell:process.platform==='win32'});
if(result.error)throw result.error;
if(result.status!==0)process.exit(result.status||1);
const version=fs.readFileSync(path.join(root,'android/app/build.gradle'),'utf8').match(/versionName\s+'([^']+)'/)[1];
const destination=path.join(root,`release/android/v${version}`);fs.mkdirSync(destination,{recursive:true});
const name=isRelease ? `Via-${version}-android-release.apk` : `Via-${version}-android-debug.apk`;
const sourceApk=isRelease
  ? path.join(root,'android/app/build/outputs/apk/prod/release/app-prod-release.apk')
  : path.join(root,'android/app/build/outputs/apk/prod/debug/app-prod-debug.apk');
fs.copyFileSync(sourceApk,path.join(destination,name));
const bytes=fs.readFileSync(path.join(destination,name));
fs.writeFileSync(path.join(destination,name+'.sha256'),crypto.createHash('sha256').update(bytes).digest('hex')+'  '+name+'\n');
console.log(`\nAPK ${isRelease ? 'de producción firmado' : 'de desarrollo'}: ` + path.join(destination,name));

const versionCode=Number(fs.readFileSync(path.join(root,'android/app/build.gradle'),'utf8').match(/versionCode\s+(\d+)/)[1]);
fs.writeFileSync(path.join(destination,'update.json'),JSON.stringify({schema:1,platform:'android',applicationId:ANDROID_APPLICATION_ID,versionCode,versionName:version,file:name,downloadUrl:`https://via-p2p.pages.dev/downloads/${name}`,size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),notes:`Vía v${version} (app.via): interfaz unificada v2, PiP nativo, CC automático, videollamadas E2EE con blur IA, grupos con Propietario y Sustitutos, caché offline de miniaturas/videos y OTA en Cloudflare.`},null,2)+'\n');
console.log('Manifiesto OTA: '+path.join(destination,'update.json'));

