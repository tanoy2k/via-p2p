#!/usr/bin/env bash
# Builds the optional Android tunnel (cloudflared for android/arm64) from Cloudflare's source, pinned by SHA-256, into
# android/app/src/main/jniLibs/arm64-v8a/libcloudflared.so. Without it the app builds and offers LAN share links only.
# Needs Go >= 1.27.3 and Android NDK 28.2.13676358 (VIA_GO_BINARY and ANDROID_NDK_HOME override the defaults).
# Provenance and the SHA-256 of the binary the maintainers ship: vendor/cloudflared/PROVENANCE.md.
set -euo pipefail
VIA_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VIA_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$VIA_ROOT/.android-toolchain/sdk}}"
VIA_NDK="${ANDROID_NDK_HOME:-$VIA_SDK/ndk/28.2.13676358}"
VIA_GO="${VIA_GO_BINARY:-$VIA_ROOT/.android-toolchain/go/bin/go}"
if [[ ! -x "$VIA_GO" ]]; then VIA_GO="$(command -v go || true)"; fi
case "$(uname -s)" in Darwin) VIA_HOST=darwin-x86_64 ;; Linux) VIA_HOST=linux-x86_64 ;; *) echo 'Build the tunnel on macOS, Linux or WSL.' >&2; exit 1 ;; esac
VIA_CC="$VIA_NDK/toolchains/llvm/prebuilt/$VIA_HOST/bin/aarch64-linux-android29-clang"
if [[ ! -x "$VIA_CC" || ! -x "$VIA_GO" ]]; then echo 'Go >= 1.27.3 or Android NDK 28.2 not found. Set VIA_GO_BINARY and ANDROID_NDK_HOME (android/README.md).' >&2; exit 1; fi
VIA_WORK="$VIA_ROOT/.android-toolchain"
VIA_OUT="$VIA_ROOT/android/app/src/main/jniLibs/arm64-v8a/libcloudflared.so"
mkdir -p "$VIA_WORK" "$(dirname "$VIA_OUT")"
VIA_ARCHIVE="$VIA_WORK/cloudflared-2026.10.3.tar.gz"
if [[ ! -f "$VIA_ARCHIVE" ]]; then curl -fL --retry 3 -o "$VIA_ARCHIVE" https://api.github.com/repos/cloudflare/cloudflared/tarball/2026.10.3; fi
python3 - "$VIA_ARCHIVE" "$VIA_WORK/cloudflared-android-source" <<'PY'
import sys,hashlib,tarfile
from pathlib import Path
archive=Path(sys.argv[1]);root=Path(sys.argv[2]);root.mkdir(parents=True,exist_ok=True)
if hashlib.sha256(archive.read_bytes()).hexdigest()!='82981d19f308ceed8caa6713589d0dfc1d0d2f8e911cc0596458c048cab2aafd':raise SystemExit('The SHA-256 of the cloudflared source does not match.')
with tarfile.open(archive) as tar:
 for member in tar.getmembers():
  parts=member.name.split('/',1)
  if len(parts)!=2 or not parts[1]:continue
  member.name=parts[1]
  if Path(member.name).is_absolute() or '..' in Path(member.name).parts or member.issym() or member.islnk():raise SystemExit('Unsupported path in the source archive.')
  tar.extract(member,root,filter='data')
PY
cd "$VIA_WORK/cloudflared-android-source"
CGO_ENABLED=1 GOOS=android GOARCH=arm64 CC="$VIA_CC" "$VIA_GO" build -mod=mod -buildmode=pie -trimpath -ldflags='-s -w -extldflags=-Wl,-z,max-page-size=16384' -o "$VIA_OUT" ./cmd/cloudflared
cp LICENSE "$VIA_ROOT/android/app/src/main/assets/licenses/cloudflared-APACHE-2.0.txt"
echo "Android ARM64 tunnel built: $VIA_OUT"
shasum -a 256 "$VIA_OUT"
