# Vía for Android

Native Java app for Android 10+ (API 29; compile and target SDK 36). The Java package is `app.via.android`. The
user interface is in Spanish. Every flavor opens the shared v2 screen (`renderer/v2`) in a WebView and keeps a native
core (identity, pairing, transfers, chat, calls) written in Java and kept in parity with the Node core in `core/`.

## Requirements

- JDK 17.
- Android SDK Platform 36 and Build Tools 35.0.0. Point `ANDROID_HOME` (or `sdk.dir` in `android/local.properties`)
  at the SDK and accept its licences with `sdkmanager --licenses`.
- The whole repository checkout, not just `android/`: the build copies the v2 screen from `renderer/v2`.
- The Gradle wrapper (8.13, distribution pinned by SHA-256) and Android Gradle Plugin 8.13.2 download themselves.

## Build

```sh
cd android
./gradlew assembleProdDebug     # Vía
./gradlew assembleCanaryDebug   # Vía Pruebas (test network)
```

APKs land in `app/build/outputs/apk/<flavor>/<buildType>/app-<flavor>-<buildType>.apk`.

From the repository root, `npm run android:build` builds the prod debug APK and copies it, with its `.sha256` and an
`update.json`, to `release/android/v<version>/`. Add `-- --release` for a signed release build (see Signing).

## Flavors

| Flavor   | applicationId          | App name    | Network                                                     |
|----------|------------------------|-------------|-------------------------------------------------------------|
| `prod`   | `app.via`              | Vía         | production                                                  |
| `canary` | `app.via.canary`       | Vía Pruebas | test network: staging relay and staging invite links only   |

Both compile the same sources (`src/main`); `src/canary` drops the `via:` and `https://via-p2p.pages.dev/@nick` link
filters and tints the launcher icon. The two install side by side, with separate data, ports and relays. The
applicationIds never change, because an installed app keeps its data only under the same one.

## Signing

Debug builds are signed with the local debug key. Release builds are signed only when these variables are set:

```sh
export VIA_KEYSTORE_PATH=/path/to/release.jks
export VIA_KEYSTORE_PASSWORD=...
export VIA_KEY_ALIAS=...
export VIA_KEY_PASSWORD=...
./gradlew assembleProdRelease
```

Without `VIA_KEYSTORE_PATH` the release APK is unsigned. The in-app updater installs an APK only if its signer matches
the installed app's, so an existing install can only be updated by APKs signed with the same key.

Published releases are signed on the maintainer's computer, never in CI: `node scripts/release-android.mjs` builds the
release, verifies the signature, prints the certificate fingerprint for `renderer/.well-known/assetlinks.json`, writes
the APK, its `.sha256` and `update.json`, and with `--upload vX.Y.Z` adds them to that GitHub release
(docs/maintainers/releasing.md).

## The v2 screen

The WebView loads `v2/` from the APK's assets. Those files are not kept under `android/`: for each variant the
`sync<Variant>V2Assets` task copies `renderer/v2` into the generated assets, so Android always ships the same screen
as desktop and web. Edit `renderer/v2`, never a copy.

## Internet share links (optional tunnel)

Share links "por Internet" use Cloudflare's `cloudflared`, packaged as
`app/src/main/jniLibs/arm64-v8a/libcloudflared.so` (arm64-v8a phones only). It is optional: without it Gradle prints
a warning, and the app offers LAN share links only and says so in the share dialog.

To build it, from the repository root: `npm run android:tunnel` (`scripts/build-android-tunnel.sh`). It needs Go
1.27.3 or newer and Android NDK 28.2.13676358 (`VIA_GO_BINARY` and `ANDROID_NDK_HOME` override the defaults), checks
the SHA-256 of the cloudflared source it downloads, and prints the SHA-256 of the result. Provenance and the SHA-256 of
the binary in the maintainers' APKs: `vendor/cloudflared/PROVENANCE.md`. On Windows, use WSL. The app never downloads
executables at run time.

## Updates

The app looks for updates in the `update.json` on `https://via-p2p.pages.dev/downloads/`, on linked desktop computers
in the same LAN, and in the latest GitHub release of `tanoy2k/via-p2p`. An offer is taken only for the same
applicationId and a higher versionCode, and the downloaded APK must match the manifest's SHA-256 and the installed
app's signer.

## Tests

`npm run test:java` (`scripts/java-interop.sh`) checks the Java core against the Node core: it compiles the Android
classes that must match `core/` (group state, invite links, account crypto, people, peer trust, mailbox crypto, device
sync) with the drivers in `test/java-interop/` and runs them against `core/` and the shared vectors in
`test/vectors/`. It needs JDK 17 and the Node dependencies (`npm ci`), and downloads two jars pinned by SHA-256 once.
There are no instrumented tests; check flows on a real phone.

## Source map (`app/src/main/java/app/via/android`)

- `ViaService`: foreground service. LAN discovery compatible with desktop, HTTPS peer server, pairing, imports and
  transfers that need the person's acceptance.
- `Identity`: TLS keys in the Android Keystore, Ed25519 signing key in the AES-GCM encrypted catalog, TOTP.
- `PeerClient`: the signed peer protocol of `core/transport.js`, pinned to each paired peer's TLS certificate.
- `Product`: channels, notes, messages, share links, activity and the MCP endpoint for agents.
- `AndroidTunnel`: runs the optional cloudflared tunnel for Internet share links.
- `Updates`, `UpdateJob`: the OTA check and download described above.
- `MainActivity`: the launcher, share and link entry point; it hands every intent to `WebAppActivity` and draws
  nothing. `SessionGate`: asks for the phone's credential after a sign-out.
- `WebAppActivity`: the WebView host of the v2 screen and its JavaScript bridge; `CallService`: call signalling and
  ringing; `CallStartReceiver`: starts `CallService` again after an app update or a reboot; `CallKickJob`: every
  15 minutes, starts it again if Android stopped it. With the app closed, calls ring only while Vía runs without
  battery restriction (asked once, and in Settings).

## MCP on Android

Agents reach the phone through a stateless Streamable HTTP endpoint bound to 127.0.0.1, with a Bearer token per agent;
requests carrying a browser `Origin` or an unexpected `Host` are refused. It is never exposed to the LAN or the
tunnel; a computer can reach it through an explicit `adb forward`. Files are published by `content://` document URI
from folders the person picked with the Storage Access Framework, never by file-system path, and share links an agent
asks for wait for the person's approval.
