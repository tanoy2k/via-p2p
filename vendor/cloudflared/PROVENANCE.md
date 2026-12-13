# cloudflared 2026.7.3

Cloudflare's Apache-2.0 licensed tunnel client. LICENSE accompanies these binaries.

- macOS arm64: copied from installed Homebrew `/opt/homebrew/bin/cloudflared`, version 2026.7.3. SHA-256 `8e8a9d5fd3e30334773745982a9088e20109ccbd4003472a766d20ab9c1c1024`.
  Release builds (`.github/workflows/release.yml`) use the official tarball instead:
  https://github.com/cloudflare/cloudflared/releases/download/2026.7.3/cloudflared-darwin-arm64.tgz
  SHA-256 `90c5a4f914d705fd70c135dba6d80b1791d254b08d6d4136301941f88330dd09`, matches the digest published by GitHub's official cloudflare/cloudflared release API.
- Windows x64: https://github.com/cloudflare/cloudflared/releases/download/2026.7.3/cloudflared-windows-amd64.exe
  SHA-256 `8635da433b6df8194746e88ed9d2589566c20e38bfc2a80e431a348b7c765841`, matches the digest published by GitHub's official cloudflare/cloudflared release API.
- Linux x64: https://github.com/cloudflare/cloudflared/releases/download/2026.7.3/cloudflared-linux-amd64
  SHA-256 `9d71c677db00134c1bd4144b7783486b654ad281b1ea62b4972098d19f770f17`, matches the digest published by GitHub's official cloudflare/cloudflared release API.

Release: https://github.com/cloudflare/cloudflared/releases/tag/2026.7.3

Executable files are excluded from Git; place these exact files in this directory before packaging. The package configuration copies only the matching platform binary. No runtime download or install script runs on the recipient's machine.

The release workflow downloads the files above, refuses any whose SHA-256 differs from the value listed here, and bundles them. When updating cloudflared, change `CLOUDFLARED_VERSION` and the `cf_sha256` values in `.github/workflows/release.yml` together with this file.

## Android arm64 (optional)

- Built from source, not downloaded: Cloudflare publishes no Android build. `scripts/build-android-tunnel.sh`
  (`npm run android:tunnel`) fetches the 2026.10.3 source tarball
  (https://api.github.com/repos/cloudflare/cloudflared/tarball/2026.10.3), checks its SHA-256
  `82981d19f308ceed8caa6713589d0dfc1d0d2f8e911cc0596458c048cab2aafd`, and builds it with Go 1.27.3 and Android NDK
  28.2.13676358 (CGO, Bionic DNS, PIE, 16 KB page alignment) into
  `android/app/src/main/jniLibs/arm64-v8a/libcloudflared.so`. The script prints the SHA-256 of what it built.
- The binary in the maintainers' APKs: SHA-256 `8232e79eeee59c8e99f4af41c7d7521c1cf5141827ccf070d8eef15f4f2afe7c`.
  A local rebuild is not guaranteed to be byte-identical (toolchain versions and host differ).
- The file is optional. A checkout without it builds an APK that logs a warning and offers LAN share links only;
  the app never downloads executables at run time.
