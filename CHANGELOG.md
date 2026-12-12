# Changelog

All notable changes to **Vía** are recorded in this file. Each release on
[GitHub Releases](https://github.com/tanoy2k/via-p2p/releases) takes its notes from the matching section.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [1.2.0] - 2026-12-12

> **Breaking: update all your devices together.** Vía 1.2 and 1.0.x do not find each other on the local network.
> On Android, 1.2 does not install over a 1.0.x APK: uninstall 1.0.x once, then install 1.2. Uninstalling deletes
> what that phone keeps (its chats, contacts and device key), so link it to your other devices again afterwards. macOS
> builds are for Apple Silicon only.
>
> This release was tagged 2.0.0 for a few hours on 2026-12-12 and is renumbered 1.2.0: 1.x never had an announced
> stable release. 1.2.0 also adds signed callers.

### Added
- **Calls carry the caller's signed `@nick`:** the calling device signs who calls whom (never with the account key),
  and the callee checks it against the caller's signed device map. A contact rings as that contact, someone else as
  "@nick · verificado", and an unsigned or unverified ring as "sin verificar". With "solo contactos" on, only a
  verified stranger leaves an invitation; an unverified ring is declined without one. On Android, the ring that
  sounds before the app opens names a caller only when the signature checks offline (a stored contact, or another
  device of your account by its key). "Verificado" covers the ring, not the media stream: the call's DTLS fingerprint
  is not signed yet (planned). See [Identity](docs/identity.md#who-is-calling).
- **Account identity:** every account has its own key from the first minute and a signed map of its devices (up to
  five). Your `@nick` belongs to the first account that claims it, signed by the account key, with or without a second
  factor. See [Identity](docs/identity.md).
- **Account recovery** with `@nick` + recovery phrase + authenticator code, with escalating limits on failed attempts.
  The recovery phrase is set up from the main screen of the desktop and Android apps; the web app can recover an
  account.
- **Mirror across your devices:** conversations belong to the person, not to one of their devices. Chats, contacts,
  groups and channels show up on every desktop and Android device of the account (the web app mirrors chats and
  contacts), and you can still choose which device an attachment goes to. See [Sync](docs/sync.md).
- **Encrypted relay mailbox:** what cannot be delivered live is sealed to the recipient device's mailbox key
  (X25519 + ML-KEM-768) and kept for up to 7 days, on desktop, Android and the web. See [Mailbox](docs/mailbox.md).
- **Post-quantum relay sessions:** relay sessions add ML-KEM-768 to the P-256 key exchange when both devices support
  it, and keep using it with that device once they have.
- **Groups that belong to their members:** signed, hash-chained group state with roles and up to 25 people, stored on
  the relay as encrypted versions; on desktop and Android. See [Groups](docs/groups.md).
- **Vía Web as a device** of your account, with local state in the browser and sealed sessions, for text chats,
  contacts and the account mirror (no files, groups or second factor yet).
- **Invite links** (`https://…/@nick` and `via://open/@nick`), accepted by the QR scanner and the Android app.
  `https://via-p2p.pages.dev/@nick` links open straight in the Android app: the website vouches for the release-signed
  `app.via` (Android App Links).
- **Test network:** a separate profile, relay and Android app (*Vía Pruebas*) for trying changes, plus automated
  end-to-end evals (`npm run eval:canary`). See [Test network](docs/test-network.md).
- **Calls:** the incoming-call card floats over every app on the Mac, a floating call window, camera controls in every
  call view, and the call stays reachable when you leave Vía.
- **CLI:** `via messages`, `via message`, `via media` and `via post` to read and post in a channel from the terminal.
- **Approval ledger on the Agents screen:** the desktop app shows its signed record of your decisions, read-only, with
  the state of its chain (see *Security*).

### Changed
- **Anyone who knows your `@nick` can call you by default.** *Llamadas solo de contactos* is now off unless you turn
  it on; a setting you already chose is kept.
- **Local network protocol:** requests between devices are signed under `x-via-*` headers and discovery announces
  itself as `via-v1`, so 1.0.x and 1.2 devices do not see each other on the LAN. Update them together.
- **Nearby discovery stays on your network:** the relay lists you only to devices behind the same public IP address.
  Being seen by people within about 70 km is a separate setting, off by default; it shares only your display name,
  `@nick` and public key, and the area comes from Cloudflare's geolocation of your connection, never from the app.
- **Agent roles and limits are enforced:** an integration is created as reader, editor or operator, and the core turns
  that role into its permissions. Its limit of 30, 60, 120 or 300 requests per minute (120 by default) is enforced on
  every call to the agent API. See [MCP and CLI](docs/mcp.md).
- **Android release APKs are signed with the project's release key,** on the maintainer's computer instead of in CI.
  APKs of the 1.0.x line were signed with a debug key, so Android will not update them in place: reinstall once (see
  the note above).
- **macOS builds are for Apple Silicon only.** `install.sh` stops on an Intel Mac instead of looking for a build that
  does not exist.
- Linking a device asks for the second factor only when one is set up; the on-screen code comparison is always
  required.
- Reserving your `@nick` no longer depends on having a second factor.

### Removed
- **Vía Labs**, the experimental edition. Only *Vía* and its test-network build *Vía Pruebas* remain.
- **Local dubbing and offline subtitle translation**, which only ran in *Vía Labs*. Captions, the CC button and the
  preferred caption language stay.
- **The v1 web screen.** The v2 screen is the only one on every platform; old links to `/index.html` open it.
- **The classic native Android screens.** The Android app always opens the same screen as desktop and web; setting up
  the authenticator on the phone moved there.
- **`fyu://` links.** Vía opens `via://` and `https://…/@nick` links.
- **Windows updates offered by a linked computer,** which ran the installer silently, and the hot patch that replaced
  the screen's files from the data folder (`bundle.sync`). Windows updates come from GitHub Releases.
- **The local `/api/hitl/record` and `/api/hitl/verify` routes.** Only your own approvals and decisions write to the
  approval ledger.
- **Controls that did nothing:** *Celular vinculado*, the online-presence switch, *Olvidar contacto* and the
  *Probar llamada entrante* test button. *Probar notificación*, the cache clear, the notification preview (Android)
  and *Mensajes de personas nuevas* now really act on the app.
- **Background blur** in the camera and in video calls: it loaded its code and model from a public CDN at run time.
- **Simulated controls on the Agents screen:** an approval simulator that accepted any code, a demo token made without
  the core, a target-device picker, and per-agent role, second-factor and rate settings that were stored but never
  enforced (enforced roles and limits replace them).
- The relay's share-link service (`/v1/share/*`, encrypted parts kept in Telegram) and the Telegram ID helper bot,
  which no app used. The encrypted Telegram channel archive stays.
- Unused protocol prototypes: the `via.v2` framing, the `via-nano` Bluetooth and LoRa mesh, and a second post-quantum
  hybrid. The post-quantum sessions that ship are unchanged.
- The old `FYU_*` and `PUENTE_*` environment variables; use `VIA_DATA_DIR`, `VIA_USER_DATA_DIR` and `VIA_MCP_TOKEN`.

### Fixed
- **"Agendar" after a call creates a real contact:** the verified `@nick` is added like an invite link and shows up in
  Contacts. Before, it only kept the caller's name on that screen. Callers are no longer matched by name, and a quick
  reply to a call goes only to the verified caller's chat.
- The landing page described ciphers and features Vía does not ship (ChaCha20-Poly1305, 0-RTT, a 128-bit replay
  window, size padding, rekeying every 64 MiB). It now matches [SECURITY.md](SECURITY.md).
- The security panel now describes the encryption each session really uses: TLS with pinned certificates on the same
  network, P-256 + ML-KEM-768 with AES-256-GCM through the relay, and X25519 + ML-KEM-768 for messages waiting in the
  mailbox.
- Group conversations mirrored to the web app showed up there as empty direct chats. The web app now skips them and
  forgets the copies older versions made, without deleting the group's messages on your other devices.
- `via media` now sends the agent token when it downloads a thumbnail or video from Vía's local server.
- The badge next to a contact with a second factor no longer says the account is verified: that status is reported by
  the contact's own device.
- The setup commands on the Agents screen (Claude Code, Cursor, Codex, Gemini, terminal) now work: they come from the
  integration the core created, with absolute paths and no `npx` fallback. Gemini registers in user scope, so the
  token stays out of a project's `.gemini/settings.json`.
- The nearby-discovery switch only changed the screen; it now turns discovery on and off on desktop and Android, and
  the 70 km switch is on Android too.
- Android updates offered by a linked desktop named an old package id, so no phone accepted them. When the website's
  update manifest cannot be read, the Android app now falls back to this repository's latest release.
- On Android, the call service starts again after an app update or a reboot, and it listens only in your account's
  call room, once your `@nick` is known; there is no shared default room.
- Android: incoming calls ring with the app closed; the call listener no longer crashes when Android restarts it, and
  asks once to run without battery restriction.
- The CLI looks for the app's data in the desktop app's folder (`…/Via/data`).

### Security
- **The approval ledger is signed with the device key.** Approvals and rejections of agent requests, approvals you give
  from another device and answers to decision cards are recorded in a hash chain, each entry signed with the device's
  Ed25519 identity key, which the entry records. `verifyChain` checks every link and every signature; entries from
  earlier versions are reported as legacy. See [Cryptography](docs/cryptography.md#hitl-ledger).
- **The core checks the second factor for approvals.** An approval counts as second-factor verified only with a fresh
  approval the core issued after checking your code or system authentication, never because the screen says so.
- **Old web account copies are erased:** the relay no longer serves the seed vaults older web versions stored, and
  erases those copies, with the message text, contacts and channel lists stored next to them, when an account is named
  and through a scheduled sweep.
- **The client's location is ignored:** the relay reads no location header or field from the app (the
  `x-via-client-geo` header and `/v1/web/geo-catalog` are gone); the 70 km area comes only from Cloudflare.
- **No code from a CDN at run time:** background blur, which imported MediaPipe from a public CDN, is gone, and the
  desktop content policy no longer allows those hosts.
- **Android call intents are hardened:** other apps cannot drive Vía's call screen by sending it an intent.
- **The unused public-channel relay route is gone:** anyone with the public token could overwrite those records,
  and its answer included the relay access key.
- The local endpoint that changed an agent's channels, role and limits without a second factor
  (`/api/agents/channel-rbac`) is gone.
- `install.sh` checks every download against the release's `SHA256SUMS` and installs nothing on a mismatch, and every
  release publishes `SHA256SUMS`.

## [1.0.2] - 2026-12-08

### Added
- **Chat without a second factor:** linking devices, adding contacts, creating groups and sending or accepting
  invitations no longer require 2FA when the account has none. Comparing the pairing code is still required when
  linking.
- **Verified accounts:** turning on a second factor (authenticator app, Touch ID or Windows Hello) shows a blue **✓**
  badge next to your name.
- **`@nick` directory across sessions:** each device publishes its `@nick` signed with its Ed25519 key, so any other
  session (Mac, Windows, Android or web) finds it by searching for the `@nick`.
- **Linking through the relay:** if the other device is not on your Wi-Fi, the request travels signed through the
  relay and both screens show the same code to compare.
- **Groups and channels through the relay:** invitations, answers, notes and a channel's catalog travel encrypted
  through the relay when members do not share a local network.
- **Official *Vía Messenger* channel** by default, replacing the empty *General* channel, with release notes, a quick
  guide and shortcuts to finish onboarding, link devices by QR and invite friends.
- **Web sign-in by QR:** scan the web app's QR from Android (native scanner) or approve it from the desktop app to
  sign the browser in to your account.
- **Camera quick menu:** long-press or swipe up on the camera button for blur, SD/HD, photo or video, and virtual
  backgrounds.

### Changed
- **The relay keeps nothing for offline recipients** (before: up to 7 days). The message stays pending on the sender
  and is retried when the recipient reconnects.
- **Simpler onboarding:** two cards, *Start now* (*Empezar ahora*) with a `@nick` and an optional name, and *I already
  use Vía on another device* (*Ya uso Vía en otro equipo*) with a QR code or a `via://` link.
- **Settings on narrow screens:** rows with selectors, diagnostics and the hooks form stack instead of squeezing the
  text.
- **Local dubbing and offline subtitle translation** are now experimental and only in *Vía Labs*.
- **Faster start on Android:** opens straight into the chat list, defers GIF loading until after the first frame, and
  plays a short logo transition when the app is ready.
- **Mobile media viewer** with a related-posts panel.

### Fixed
- The player's on-screen controls show again in the feed with autoplay, in the preview and in the desktop
  picture-in-picture window.
- The CC button turns subtitles on and off again when autoplay recreates the video.
- YouTube: no Vía controls or menu on top of the player; the full-screen area opens Vía's preview.
- Contacts and groups show the person's `@nick` and name instead of the device name, and MCP agents can read the
  channels they create.
- Web QR sign-in polling.
- Smooth scrolling in the feed and the media viewer; two-line titles in related cards no longer get cut; an error when
  opening the full preview from *Shared content* or the mobile feed.

## [1.0.1] - 2026-12-06

### Added
- **Native calls on Android:** incoming calls use Android's call notification style with a full-screen intent, show on
  the lock screen, turn the screen on, and use the system ringtone and vibration, routed to headphones when connected.
- **Quick replies to a call:** *Reply with a message* on the incoming-call screen, with four preset texts, a custom
  reply, and *Reply with a quick voice note* (ends the call, opens the chat and starts recording).
- **Release workflow with Android:** the release workflow builds macOS (`.dmg`), Windows (`.exe`, `.zip`), Linux
  (`.deb`, `.tar.gz`) and Android (`.apk`), publishes a `.sha256` file next to each, and takes the release notes from
  this changelog.

### Fixed
- Android calls now ring when the phone is locked or another app is open: the background call service follows the
  user's real handle and remembers it.
- `npm run dist:linux` builds both `.deb` and `.tar.gz`.

## [1.0.0] - 2026-12-06

### Added
- **First public release of the source code.**
- **One composer for voice, short video and text:** one tap switches between voice and short video, typing turns the
  button into *Send*, recordings can be previewed before sending, and a hands-free mode offers dictation, view-once and
  preview.
- **Calls and screen sharing:** tap for a voice call, hold for video; on-device background blur; choose a full screen
  or a window to share on macOS and Windows.
- **QR scanner and a simpler *Connect* dialog:** your QR shows at once, live scanning, and one *Contacts* tab for
  connected contacts and devices on the local network.
- **Android Share Sheet:** sharing a link, photo or file from any Android app opens the chat list with a ready-to-send
  preview.
- **Installers:** manifests for Homebrew, winget and Scoop, a `.deb`, the `install.sh` script and an automated
  release workflow.

### Changed
- **Faster start on Android** through a cached script bytecode keyed to the installed version.
- **Mobile-first landing page** with an interactive showcase and copyable install commands.
- **Quieter notifications:** native grouping on Android and a *Read later* button.
- **Smoother motion** in carousels and previews, galleries of up to 24 images, and a guide in empty chats and channels.
