# Vía

**Private, direct messaging for you, your devices and your AI agents.**

[![Release](https://img.shields.io/github/v/release/tanoy2k/via-p2p?include_prereleases&label=release&style=flat-square&labelColor=0D1013)](https://github.com/tanoy2k/via-p2p/releases)
[![Status: beta](https://img.shields.io/badge/status-beta-F59E0B?style=flat-square&labelColor=0D1013)](#status)
[![CI](https://github.com/tanoy2k/via-p2p/actions/workflows/ci.yml/badge.svg)](https://github.com/tanoy2k/via-p2p/actions/workflows/ci.yml)
[![Platforms](https://img.shields.io/badge/platforms-macOS%20%C2%B7%20Windows%20%C2%B7%20Linux%20%C2%B7%20Android%20%C2%B7%20Web-38BDF8?style=flat-square&labelColor=0D1013)](#install)
[![License: MIT](https://img.shields.io/badge/license-MIT-94A3B8?style=flat-square&labelColor=0D1013)](LICENSE)

*[Leer en español](README.es.md)*

> **Public beta: Vía 0.15.** Vía has no stable release yet. Expect bugs, and changes that can break compatibility
> between 0.x versions, until 1.0.0. See [Status](#status).

Vía is an end-to-end encrypted, peer-to-peer messenger. Chat, call, and move files between macOS, Windows, Linux,
Android and the web, directly over your local network when you can and through a small relay when you cannot. You sign
up with a `@nick`, not a phone number. And AI agents can join your conversations through MCP or a CLI, with scoped
permissions and decisions you approve from any device.

- **Web app:** <https://via-p2p.pages.dev>
- **Downloads:** <https://github.com/tanoy2k/via-p2p/releases>
- **Documentation:** [docs/](docs/README.md)
- **Security model and reporting:** [SECURITY.md](SECURITY.md)

## Contents

1. [Status](#status)
2. [Features](#features)
3. [Install](#install)
4. [Build from source](#build-from-source)
5. [Tests](#tests)
6. [Architecture](#architecture)
7. [Security model](#security-model)
8. [Documentation](#documentation)
9. [Contributing](#contributing)
10. [License](#license)

## Status

Vía is **beta software**, version 0.15 included: protocols, storage formats and APIs can still change, and you should
not rely on it where a security failure would hurt someone.

- **Not audited.** No third party has reviewed the code or the cryptography.
- **Desktop builds are not code-signed.** macOS and Windows will warn about an unidentified developer.
- **Releases are numbered 0.x until the first stable release, 1.0.0.** While the version starts with 0, a minor
  version (0.15 → 0.16) can break compatibility. What changed is in the [changelog](CHANGELOG.md).
- **1.x preview builds do not see 0.15 on the local network.** If you ran one, update all your devices
  together and reinstall the Android app once (see [Android](#android)).
- **The interface is mostly in Spanish.** The documentation is in English; this README is also
  [in Spanish](README.es.md).

## Features

**Messaging**

- 1:1 chats with replies, reactions, pinned messages, voice notes, short videos and link previews (tracking parameters
  can be stripped first).
- **Groups** that belong to their members, not to a server or a device: signed membership, roles (owner, admin,
  writer, reader), up to 25 people, on desktop and Android. [How groups work](docs/groups.md).
- **Channels** hosted on one of your devices, with broadcast mode, rooms and a shared-content gallery.
- **Every device of your account shows the same chats**, contacts, groups and channels (up to five devices), synced
  device to device; the web app mirrors chats and contacts. You can still send a file to one specific device.
  [How sync works](docs/sync.md).
- Messages for a device that is offline wait, sealed, in its relay mailbox for up to 7 days.
  [Mailbox](docs/mailbox.md).

**Files and calls**

- Files and folders go **directly over the local network** (up to 5 GB per file) with a SHA-256 check on arrival;
  through the relay, up to 5 MiB per file today.
- Temporary, revocable read-only share links with a QR code, for people without Vía.
- Voice and video calls over WebRTC, screen or window sharing on macOS and
  Windows, and a native incoming-call screen on Android.
- Android Share Sheet: share from any app straight into a Vía chat.

**Identity**

- No phone number, no email: your account is a key pair and a `@nick` in a signed directory.
- Optional second factor (authenticator app, Touch ID, Windows Hello) and account recovery with `@nick` + recovery
  phrase + authenticator code. [Identity](docs/identity.md).

**AI agents and integrations**

- An **MCP server** and a **CLI** give agents (Claude, Cursor, Codex, Gemini or any MCP client) a scoped token.
  Agents post progress and files, send decision cards you answer from any device, and pass short-lived secrets
  between your machines. Agents cannot run commands on your machines. [MCP and CLI](docs/mcp.md).
- In the core, without a screen yet: a local [Bot API](docs/bot-api.md), opt-in
  [Telegram and Slack bridges](docs/channel-bridges.md) and an
  [encrypted channel archive in Telegram](infra/relay/TELEGRAM.md). A [theme format](docs/theme-protocol.md) anyone
  (or any agent) can write, with a validator; the apps do not load themes yet.

## Install

All binaries come from [GitHub Releases](https://github.com/tanoy2k/via-p2p/releases). Each file in a release has a
matching `.sha256` next to it, and `SHA256SUMS` lists them all; check the file before you run it. The `install.sh`
script checks every download against `SHA256SUMS` and stops on any mismatch. macOS and Windows builds are not
code-signed yet.

### macOS (Apple Silicon)

```bash
# The install script downloads the .dmg, checks it and copies Via.app to /Applications
curl -fsSL https://via-p2p.pages.dev/install.sh | sh
```

Releases are built for Apple Silicon only. Because the app is not signed, open it the first time with right-click →
**Open**.

### Linux (x64)

```bash
# Install script: .deb through apt on Debian/Ubuntu, otherwise the .tar.gz into ~/.local
curl -fsSL https://via-p2p.pages.dev/install.sh | sh

# Or the .deb directly (Debian/Ubuntu); replace 0.15.3 with the latest version
curl -fsSLO https://github.com/tanoy2k/via-p2p/releases/latest/download/Via-0.15.3-linux-amd64.deb
sudo apt install ./Via-0.15.3-linux-amd64.deb
```

Vía stores its keys in the Secret Service keyring (`secret-tool`); without a working keyring it refuses to start
rather than keep keys in the clear.

### Windows 10 / 11 (x64)

Download `Via-<version>-win-x64.exe` (installer) or `Via-<version>-win-x64.zip` (portable) from the
[latest release](https://github.com/tanoy2k/via-p2p/releases/latest) and check it against its `.sha256`.
SmartScreen will warn because the build is not signed. See [Vía on Windows](docs/windows.md) for the firewall and a
first transfer.

### Android

Download `Via-<version>-android.apk` from the [latest release](https://github.com/tanoy2k/via-p2p/releases/latest),
check it against its `.sha256`, and install it (you need to allow installs from your browser or file manager).
Release APKs are signed with the project's release key. The 1.x preview APKs were signed with a debug key,
so Android will not install 0.15 over them: uninstall the preview first. That deletes what the phone keeps (chats, contacts and its device
key), so link it to your other devices again afterwards.

### Web

Open <https://via-p2p.pages.dev>. The web app does less than the desktop and Android apps (text chats, contacts and
the account mirror; no file transfer between devices, groups or second factor) and has fewer protections; see
[Platforms](docs/platforms.md) and the [security model](#security-model).

## Build from source

Requirements: **Node.js 24** (what CI uses; the core and the test suite need ML-KEM-768 in `node:crypto`) and npm.
Android needs JDK 17 and the Android SDK.

```bash
git clone https://github.com/tanoy2k/via-p2p.git
cd via-p2p
npm ci
npm start                 # desktop app (Electron)
```

Other entry points:

```bash
npm run dev               # headless core + the screen in your browser (development keys, NOT protected by the OS)
npm run web               # local web platform on 127.0.0.1 (same caveat)
npm run cli -- --help     # the CLI; see docs/mcp.md
npm run mcp               # the MCP server (needs --data-dir and a token; see docs/mcp.md)
```

Packages:

```bash
npm run dist:mac                                   # .dmg and .zip
npx electron-builder --win nsis zip --x64          # .exe (NSIS) and .zip, as the release workflow does
npm run dist:linux                                 # .deb and .tar.gz
cd android && ./gradlew assembleProdDebug          # Android APK (debug-signed)
```

Desktop packages bundle Cloudflare's `cloudflared` from `vendor/cloudflared/` (the binaries are not in Git; see
[PROVENANCE.md](vendor/cloudflared/PROVENANCE.md)). Signing and notarization are described in
[Releasing](docs/maintainers/releasing.md).

## Tests

```bash
npm test                  # Node test suite: logic, crypto, shared vectors, fault injection, security checks
npm run test:java         # Android's Java core against the Node core and the shared vectors (JDK 17)
npm run eval:canary       # end-to-end evals against the test network's relay (not a PR gate)
```

`npm test` and `npm run test:java` run offline and gate every pull request in CI. The evals start three cores on the
separate test network and check the directory, contacts, messages, the real screen in headless Chrome, groups, the
second factor and the account mirror; see [Test network](docs/test-network.md).

## Architecture

```mermaid
flowchart LR
    subgraph Devices["Your devices"]
      D["Desktop · Node core in Electron"]
      A["Android · Java core"]
      W["Web · browser core"]
    end
    S["Screen (renderer/v2), the same UI on every platform"]
    R["Relay · Cloudflare Worker\nsealed envelopes · @nick directory · mailbox · group slots"]

    S --- D
    S --- A
    S --- W
    D <-->|"LAN, TLS"| A
    D <-->|"sealed"| R
    A <-->|"sealed"| R
    W <-->|"sealed"| R
```

- **Cores** own the keys, the state and the networking: Node (`core/`) on desktop and in the CLI and MCP server, Java
  on Android (`android/`), and a browser core for the web. Code that must agree byte for byte is checked across
  languages with shared vectors.
- **One screen** (`renderer/v2`) runs everywhere and talks to its core.
- **Routes:** the local network first (HTTPS with pinned certificates), then sealed sessions through the relay, then
  the mailbox for offline devices. Calls use WebRTC.
- **The relay** (`infra/relay`) is a Cloudflare Worker with Durable Objects. It checks signatures, forwards sealed
  envelopes and hosts the directory, the mailbox, group state slots and call signalling.

More in [Architecture](docs/architecture.md), [Connectivity](docs/connectivity.md) and
[Cryptography](docs/cryptography.md).

## Security model

This is a summary. [SECURITY.md](SECURITY.md) is the reference, and the place to read before reporting a
vulnerability.

**What Vía aims to protect**

- Message and file content between your devices and your contacts' devices: TLS with pinned certificates and signed
  requests on the LAN, sealed sessions through the relay (P-256 ECDH signed with Ed25519, AES-256-GCM, plus
  ML-KEM-768 when both devices support it), and sealed envelopes (X25519 + ML-KEM-768) in the mailbox.
- Your identity without a phone number: Ed25519 keys, a device map signed by your account key, and a `@nick`
  directory that accepts changes only from the same account.
- Agent actions: scoped tokens checked by the core on every request, your approval for what an agent asks to do (with
  a recent second-factor check for sensitive operations), and no way for an agent to run commands.
- Keys at rest: Keychain on macOS, DPAPI on Windows, the Secret Service on Linux (no plaintext fallback), and a key in
  the Android Keystore. On the web, keys live in the browser, without an OS keychain or biometrics.

**Known limits today**

- **Not audited** by a third party.
- **First contact is trust on first use.** Vía trusts the keys the directory returns when you add someone, does not
  warn if a `@nick` later points to another account, and offers no safety-number comparison, so whoever controls the
  directory could impersonate someone you add.
- **Post-quantum protection is partial.** Relay sessions and the mailbox use ML-KEM-768, but the LAN relies on the
  platform's TLS, sessions with older versions stay classical, a first session can be kept classical by an attacker
  who controls the relay, and identity signatures are not post-quantum.
- **Metadata:** the relay sees IP addresses, device addresses (hashes of public keys), who talks to whom, sizes and
  timing, and session hellos carry your device name, display name and `@nick` in the clear. LAN announcements and
  nearby discovery (which goes through the relay) also carry them. Nearby discovery groups devices by public IP
  address, so behind carrier-grade NAT or a shared VPN it can show your device and LAN address to strangers, and its
  entries are not signed.
- **Call signalling is not authenticated** by device keys: anyone with the public relay token and your `@nick` can
  ring your devices under any name and read the call setup. Calls use STUN only, with no TURN relay.
- **Recovery:** the relay holds both the authenticator secret and your phrase-wrapped account key, so against the
  relay your account key is protected by the phrase alone. Use a long one. An account created in the web app has no
  recovery copy and lives only in that browser.
- **Old web data:** text, contacts, channel lists and seed vaults that older web versions stored on the relay are no
  longer served, and the relay erases them (see [SECURITY.md](SECURITY.md)).
- **The HITL approval ledger** is a local record on the desktop: each decision is signed with the device key and
  `verifyChain` checks the signatures, but whoever controls the device can rewrite it. It proves nothing to anyone
  else.
- **Share links** are bearer links until they expire. Internet links go through a Cloudflare quick tunnel, where
  Cloudflare terminates TLS.
- **The relay access token in the clients is public**; it limits usage but is not a secret.
- **Distribution:** macOS and Windows builds are not code-signed. `install.sh` checks downloads against the release's
  `SHA256SUMS`, which proves integrity, not origin.
- No specific countermeasures against timing side channels, and no protection against a compromised device.

## Documentation

| | |
| --- | --- |
| [Getting started](docs/getting-started.md) | Accounts, contacts, devices, files, groups, calls |
| [Architecture](docs/architecture.md) · [Connectivity](docs/connectivity.md) · [Cryptography](docs/cryptography.md) | How it works |
| [Identity](docs/identity.md) · [Sync](docs/sync.md) · [Groups](docs/groups.md) · [Mailbox](docs/mailbox.md) · [Protocol](docs/protocol.md) | Specifications |
| [MCP and CLI](docs/mcp.md) · [Agent host](docs/agent-host.md) · [Bot API](docs/bot-api.md) · [Channel bridges](docs/channel-bridges.md) · [Themes](docs/theme-protocol.md) | Agents and integrations |
| [Test network](docs/test-network.md) · [Releasing](docs/maintainers/releasing.md) | Contributors and maintainers |

## Contributing

Bug reports, fixes, translations and reviews are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. Please report
security issues privately as described in [SECURITY.md](SECURITY.md), not in public issues.

## License

[MIT](LICENSE) © Fabio Italiano.
