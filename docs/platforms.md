# Platforms

Vía runs the same screen (`renderer/v2`) everywhere, on top of a core that differs per platform. This page lists what
each platform adds or lacks.

## At a glance

| | Desktop (macOS, Windows, Linux) | Android | Web |
| --- | --- | --- | --- |
| Core | Node (`core/`) inside Electron | Java (`android/`) | Browser (`renderer/v2/modules/browser-core.js`) |
| LAN discovery and direct transfer | Yes | Yes | No |
| Relay and mailbox | Yes | Yes | Yes |
| Text chats, contacts, account mirror | Yes | Yes | Yes (chats and contacts) |
| Files between devices | Yes | Yes | No |
| Groups (people-based) | Yes | Yes | Not yet |
| Channels | Yes | Yes | Local only, not shared |
| Calls | Yes, plus screen/window sharing on macOS and Windows | Yes, native incoming-call screen | Yes |
| Keys at rest | OS keychain (Keychain, DPAPI, Secret Service) | Android Keystore | Browser storage (IndexedDB), no OS keychain |
| Biometrics / second factor | Touch ID, Windows Hello, authenticator app | Fingerprint or face, authenticator app | None (an authenticator code is used only to recover an account) |
| Recovery phrase | Set and use | Set and use | Use only (recover an existing account) |
| MCP server and CLI | Yes | No | No |

## Desktop (Electron)

- **Packaging:** `.dmg` and `.zip` on macOS, NSIS installer and `.zip` on Windows, `.deb` and `.tar.gz` on Linux. The
  release workflow builds macOS for Apple Silicon and Windows and Linux for x64.
- **Screen and window sharing** (`app/main.js`): uses `desktopCapturer` to list screens and windows with live
  thumbnails before a call starts sending.
- **Local server** (`core/local-http.js`): serves the screen on the loopback interface with a strict
  Content-Security-Policy (`default-src 'self'`, `base-uri 'none'`, `frame-ancestors 'none'`), the API the screen
  uses, the agent API for MCP and the CLI, the [Bot API](bot-api.md) and a media proxy that refuses private and local
  addresses.
- **Tray and links:** Vía registers the `via:` URL scheme and keeps running in the tray when its window is closed.
- **Bundled tunnel:** desktop builds ship `cloudflared` for temporary share links that need a public HTTPS URL (a
  Cloudflare quick tunnel; Cloudflare terminates TLS for those links).
- **Test network:** `--canary` opens a separate profile on the test network. See [Test network](test-network.md).

## Android

The Android app hosts the same screen in a WebView, backed by a native core and foreground services.

- **Background service:** keeps LAN discovery, transfers, relay sessions and device sync running.
- **Incoming calls:** a call service listens for calls while the app is in the background. An incoming call wakes the
  screen, plays the system ringtone (routed to headphones when they are connected), vibrates and shows a full-screen
  `CallStyle` notification over the lock screen, with **Answer**, **Decline** and quick replies.
- **QR scanner:** a native scanner reads pairing codes, web sign-in codes and invite links.
- **Deep links:** `via://open`, `via://pair`, `via://join`, `via://channel`, `via://web-login`, `via://auth`, and
  `https://…/@nick` invite links.
- **Share Sheet:** sharing text, links or files from any app to Vía opens the chat picker with the item ready to send.
- **Local media proxy:** a loopback proxy with a small disk cache lets the WebView play remote videos and thumbnails.
- **Fast start:** versioned assets with long-lived cache headers and the V8 code cache; the app opens on the chat list.
- **Internet share links:** need the optional `cloudflared` tunnel built into the APK (`scripts/build-android-tunnel.sh`);
  without it the app offers LAN links only.
- **Build variants:** `prod` is the regular app ("Vía"), and `canary` ("Vía Pruebas") is a test-network variant that
  installs next to it (see [Test network](test-network.md)).

Release APKs are the `prod` variant signed with the project's release key (see [Releasing](maintainers/releasing.md)).

## Web

The web app at <https://via-p2p.pages.dev> is a device of its own: it holds its own key, keeps state in IndexedDB,
and talks to other devices through the relay with the same sealed sessions and mailbox. It can create an account,
recover one with `@nick`, recovery phrase and authenticator code, or be linked to an account by QR code from another
device. The relay does not store its messages.

Limits compared with the native apps:

- Text messages, reactions, deletions, contacts and your own devices only. No files between devices, no
  people-based groups, no shared channels, no agents.
- No LAN discovery or direct LAN transfer.
- No second factor and no recovery phrase setup. An account created in the browser has no recovery copy and lives
  only in that browser; signing out deletes it.
- No OS keychain and no biometric unlock; keys live in the browser's IndexedDB.
- Browsers without Ed25519 in WebCrypto can sign in by QR but cannot hold sealed sessions.
- No safety-number comparison (no platform has one).

`scripts/build-pages.mjs` builds the static bundle (`dist-pages`) for Cloudflare Pages: the landing page, the app
under `/v2/`, the `install.sh` script and a small `_worker.js`.

## Interface language

The interface is currently mostly in Spanish, with partial English. Contributions to translation are welcome.
