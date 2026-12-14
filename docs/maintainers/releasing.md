# Releasing

How a Vía release is cut, what the release workflow produces, and how to turn on code signing and notarization for
the desktop builds. Desktop packaging uses `electron-builder`, configured in `package.json` (`build`).

## 1. Prepare

1. Bump `version` in `package.json` and refresh the lockfile with `npm install --package-lock-only`, so `npm ci` keeps
   working in CI and in the release workflow.
2. Set the same version as `versionName` in `android/app/build.gradle` (and raise `versionCode`), as
   `VIA_APP_VERSION` in `renderer/v2/v2.js`, which the settings screen shows, and as `appVersion` in
   `renderer/v2/modules/browser-core.js` and `scripts/build-pages.mjs` (the web app). `test/app-version.test.js`
   fails while they differ or while the changelog has no section for that version.
3. Add a `## [x.y.z] - YYYY-MM-DD` section to [CHANGELOG.md](../../CHANGELOG.md). The release workflow copies that
   section into the release notes; without it, it falls back to the last 25 commit subjects.
4. Make sure `npm test` and `npm run test:java` pass.

## 2. Tag

Pushing a tag `vX.Y.Z` (or running the workflow by hand with a tag) starts
[`.github/workflows/release.yml`](../../.github/workflows/release.yml). It first checks that the tag is a semantic
version and that the tag, without the `v` and without a pre-release suffix, equals `version` in the tagged
`package.json`: `v0.15.0` and `v0.15.0-rc.1` both need `0.15.0`. Otherwise it stops before building anything.

A tag with a pre-release suffix (`v0.15.0-rc.1`) is published as a pre-release. It never becomes the latest release,
which is what `install.sh` and the Android app's update fallback read. Its notes come from a `## [0.15.0-rc.1]`
section if there is one, otherwise from `## [0.15.0]`. Its installers carry the plain version (`Via-0.15.0-…`), the
one in `package.json`.

A tag without a suffix is published as the latest release, whatever its major version: `v0.15.0` is a normal release,
not a pre-release. Nothing in the workflow, `install.sh` or the Android updater treats major version 0 specially.
Vía is labelled *Beta* by the apps and the website themselves (`VIA_APP_CHANNEL` in `renderer/v2/v2.js`, the about
panel in `app/main.js`, the landing page), not by GitHub's pre-release flag, until 1.0.0.

| Job | Runner | Output |
| --- | --- | --- |
| Release notes | Ubuntu | The CHANGELOG section for the version |
| macOS | `macos-latest` (Apple Silicon) | `Via-<ver>-mac-arm64.dmg` and `.zip` |
| Windows | `windows-latest` | `Via-<ver>-win-x64.exe` (NSIS) and `.zip` |
| Linux | `ubuntu-latest` | `Via-<ver>-linux-amd64.deb` and `Via-<ver>-linux-x64.tar.gz` |

The desktop jobs download the matching `cloudflared` binary before packaging. The publish job writes a `SHA256SUMS`
for all the files plus a `.sha256` per file, and creates (or updates) the GitHub release with them. When it updates an
existing release, it keeps the `SHA256SUMS` lines of files it did not build, such as the Android ones.

The Android APK is not built by the workflow: it is signed on the maintainer's computer and added to the release
afterwards (section 4).

Things the workflow does **not** do today:

- It builds macOS for Apple Silicon only; there is no Intel or universal build.
- It does not sign or notarize the desktop builds (see below).
- It does not build or sign the Android APK (section 4).
- It does not change version numbers in the repository (section 1).
- It does not deploy the website (section 5).

## 3. Code signing and notarization (macOS and Windows)

Without signing, macOS Gatekeeper and Windows SmartScreen warn users that the app is from an unknown developer. In
local builds without certificates, `package.json` keeps `"identity": null` in `build.mac` and `"signExecutable": false`
in `build.win`.

### Files

| File | Purpose |
| --- | --- |
| `build/entitlements.mac.plist` | Hardened Runtime entitlements for Electron, V8's JIT, networking and the camera. |
| `scripts/notarize-mac.mjs` | `afterSign` hook that notarizes with `xcrun notarytool` when the Apple variables are set, and skips otherwise. |
| `scripts/verify-release-signing.mjs` | Checks the entitlements file, the signing variables and the `codesign` status of a built app. |

### macOS entitlements

Apple requires the Hardened Runtime to notarize an `.app` or `.dmg`. `build/entitlements.mac.plist` declares:

- `com.apple.security.cs.allow-jit`: V8 JIT.
- `com.apple.security.cs.allow-unsigned-executable-memory`: executable memory used by Electron's renderers.
- `com.apple.security.cs.allow-dyld-environment-variables`: dynamic loading for helper binaries such as `cloudflared`.
- `com.apple.security.network.client`: outgoing HTTPS/WSS (relay, STUN, WebRTC).
- `com.apple.security.network.server`: listening on the local network (discovery and the TLS server between devices).
- `com.apple.security.device.camera`: QR scanning, photos, video notes and video calls.
- `com.apple.security.device.audio-input`: the microphone, for voice notes, video notes and calls.

### Environment variables

macOS (Developer ID Application certificate and Apple notary service), before `npm run dist:mac`:

```bash
export CSC_LINK="file:///secure/path/DeveloperID_Application.p12"   # or the .p12 in base64
export CSC_KEY_PASSWORD="…"
export APPLE_ID="you@example.com"
export APPLE_APP_SPECIFIC_PASSWORD="xxxx-xxxx-xxxx-xxxx"
export APPLE_TEAM_ID="ABCDE12345"
```

Windows (Authenticode certificate), before `npx electron-builder --win nsis zip --x64` (what the release workflow
runs):

```bash
export WIN_CSC_LINK="file:///secure/path/Authenticode.pfx"          # or the .pfx in base64
export WIN_CSC_KEY_PASSWORD="…"
```

In CI, store these as repository secrets.

### `package.json` changes

In `build.mac`, replace `"identity": null` with the Hardened Runtime settings (keep the existing `extendInfo`):

```json
"mac": {
  "category": "public.app-category.productivity",
  "icon": "assets/via.icns",
  "hardenedRuntime": true,
  "gatekeeperAssess": false,
  "entitlements": "build/entitlements.mac.plist",
  "entitlementsInherit": "build/entitlements.mac.plist",
  "notarize": true
}
```

In `build.win`, enable signing:

```json
"win": {
  "target": ["nsis", "zip"],
  "signAndEditExecutable": true,
  "signExecutable": true,
  "icon": "assets/via.ico"
}
```

### Verify

Local inspection (never fails for missing certificates):

```bash
node scripts/verify-release-signing.mjs
```

It checks that `build/entitlements.mac.plist` exists, is valid XML (`plutil -lint` on macOS) and has the required
keys; reports which macOS and Windows signing variables are set; and, if a built app is present, runs
`codesign -dv --verbose=4` and reports whether the signature is ad hoc or Developer ID, with its authority and team
identifier. The script currently looks for the app at a fixed release folder; point it at your build if needed.

Strict mode for CI (exits with `1` if a certificate variable is missing or the entitlements are invalid, so unsigned
binaries are not published by mistake):

```bash
node scripts/verify-release-signing.mjs --strict
```

Manual checks after `npm run dist:mac`:

```bash
codesign --verify --deep --strict --verbose=2 "release/v<version>/mac-arm64/Via.app"
spctl -a -t exec -vv "release/v<version>/mac-arm64/Via.app"
```

## 4. Android release

The Android release key never leaves the maintainer's computer: it is not a repository secret and the workflow never
sees it. Every published APK must be signed with that same key, because the in-app updater installs an update only
when its signer matches the installed app's. Keep the keystore and its passwords backed up offline.

After the workflow has published the release for tag `vX.Y.Z` (and with `versionName` in `android/app/build.gradle`
set to `X.Y.Z`), on the maintainer's computer:

```bash
npm run android:tunnel        # optional: the native cloudflared library; without it the APK offers LAN links only
export VIA_KEYSTORE_PATH=/secure/path/via-release.jks
export VIA_KEYSTORE_PASSWORD=…
export VIA_KEY_ALIAS=…
export VIA_KEY_PASSWORD=…
node scripts/release-android.mjs                    # build and verify only
node scripts/release-android.mjs --upload vX.Y.Z    # build, verify and add to the release
```

`scripts/release-android.mjs` never prints those values. It:

1. builds the `prodRelease` variant through `scripts/build-android.mjs --release`;
2. checks the signature with `apksigner`, refuses an APK signed with the Android debug key, and prints the signing
   certificate's SHA-256, also as the `renderer/.well-known/assetlinks.json` entry that lets Android open
   `https://via-p2p.pages.dev/@nick` links in the app (that file must list the release certificate);
3. writes `release/android/vX.Y.Z/Via-X.Y.Z-android.apk`, its `.sha256`, and `update.json`, the manifest the app's
   updater reads (it names the APK in `file`);
4. with `--upload vX.Y.Z`, merges the APK's and `update.json`'s lines into the release's `SHA256SUMS` and uploads the
   four files with `gh release upload --clobber` (`gh` must be logged in with write access to the repository).

If the workflow runs again for the same tag, it keeps those `SHA256SUMS` lines; the Android files stay in the
release.

## 5. Cutting 0.15.0, the first public beta

Vía is numbered 0.x until its first stable release, 1.0.0: while the version starts with 0, a minor version can break
compatibility. The preview builds were numbered 1.x, so two numbers must keep growing even though the version
name went down:

- **`versionCode`** (`android/app/build.gradle`): the Android updater compares only `versionCode`, and Android refuses
  to install a lower one over a higher one. The last preview shipped as 202, so 0.15.0 is 203, and every later release
  raises it.
- **The latest release on GitHub:** the publish job passes `--latest` explicitly, so `v0.15.0` becomes the latest
  release even if a `v1.x` release exists in the same repository. `install.sh` reads only the latest release's tag.

The 1.x preview builds and 0.15 do not find each other on the LAN, and Android phones with a 1.x APK (signed with a
debug key) must reinstall once. Cut it in this order.

1. **Prepare** (section 1): `package.json`, the lockfile, `versionName '0.15.0'` with `versionCode 203`,
   `VIA_APP_VERSION`, the web app's `appVersion` and the `## [0.15.0]` section of the changelog, with `npm test` and
   `npm run test:java` passing.
2. **Release candidate.** Tag the commit and push the tag to `tanoy2k/via-p2p`:

   ```bash
   git tag v0.15.0-rc.1
   git push origin v0.15.0-rc.1
   ```

   The workflow publishes a pre-release with the desktop installers. `scripts/release-android.mjs --upload` takes
   only `v<versionName>` (`v0.15.0`), so for the candidate build the APK without `--upload` and install it from
   `release/android/v0.15.0/` by hand. Try at least two 0.15 devices on the same LAN, one of them Android, and a
   desktop on each platform. For another round, fix the problem and tag `v0.15.0-rc.2`.
3. **Final tag.** Tag the commit of the last good candidate and push it:

   ```bash
   git tag v0.15.0 "v0.15.0-rc.1^{commit}"     # the last good candidate
   git push origin v0.15.0
   ```

   The workflow publishes the release as the latest one, with the `## [0.15.0]` notes.
4. **Android.** On the maintainer's computer, with the `VIA_KEYSTORE_*` variables set (section 4):

   ```bash
   node scripts/release-android.mjs --upload v0.15.0
   ```

   Check that the certificate SHA-256 it prints is the one in `renderer/.well-known/assetlinks.json`.
5. **Website.** Deploy Cloudflare Pages last, once every download is in the release:

   ```bash
   npm run pages:deploy     # scripts/build-pages.mjs, then wrangler pages deploy (needs a logged-in wrangler)
   ```

   It publishes the landing page (whose download buttons open the latest release), the web app, `install.sh` and
   `/.well-known/assetlinks.json`, which lets Android open `https://via-p2p.pages.dev/@nick` links in the app.
   Afterwards, check that `curl -fsSL https://via-p2p.pages.dev/install.sh | sh` installs 0.15.0 on a Mac or Linux
   machine.

## 6. Deploying the Test (`canary`) and Main (`production`) networks

Relay workers and Cloudflare Pages sites for both networks are kept strictly separated (see
[Test network](../test-network.md#deploying-test-canary-and-main-production)):

- **Test network first:** `npm run relay:deploy:staging` (deploys `env.staging` in `infra/relay/wrangler.jsonc` as
  `via-relay-staging` with `VIA_ACCOUNT_TTL_DAYS=30`), then `VIA_PAGES_RELAY_TOKEN="…" npm run pages:deploy:staging`
  (deploys `dist-pages-staging` to `via-p2p-staging` and refuses to build without the staging token), followed by
  `npm run eval:canary`.
- **Main network:** `npm run relay:deploy:prod` (`wrangler deploy --env=""` -> `via-relay`), publish the release tag
  and signed Android APK (sections 2 and 4), and run `npm run pages:deploy` last so every download is already live.
