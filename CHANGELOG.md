# Changelog

All notable changes to **Vía** are recorded in this file. Each release on
[GitHub Releases](https://github.com/tanoy2k/via-p2p/releases) takes its notes from the matching section.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). Vía is in beta until 1.0.0, its first stable release: while the version
is 0.x, minor versions may break compatibility.

## [Unreleased]

## [0.15.6] - 2026-12-31

### Added
- **Add your other devices to the same account, the easy way.** A new phone joins by scanning the QR shown on the
  computer (Ajustes → Mis equipos → «Vincular un celular»); a new computer shows its own QR and the phone scans it
  (Mis equipos → «Vincular una computadora»). The device that holds the account key confirms with Touch ID, the
  system password or the fingerprint, and the new device asks «¿Es TU cuenta @nick?» after checking the nick against
  the directory. A short PIN shown on the new phone is typed on the computer, so a leaked code is useless on its own.
  See [Linking a device](docs/account-link.md).
- **Mis equipos** is the first entry in Ajustes: every device of the account with its platform, the date it was
  added and a short fingerprint, «Este equipo», one-tap removal (behind the fingerprint on Android) and a notice on
  every device when one is added. A linked device shows «Este equipo es parte de la cuenta @nick» with a way out.
- **Keep your account when moving from the Labs build on macOS.** On first start Vía offers to bring the Labs
  account over (chats, contacts and files). The Mac asks for your password once; the Labs folder is left untouched
  and nothing is replaced if Vía already has data.
- Local full-text search over chat history.
- **Give an existing agent access to another channel** from Ajustes → Agentes IA → Canales, without a new token.
  Adding a channel asks for Touch ID or the system password on the computer; removing one is immediate.

### Changed
- A fresh install no longer creates an account silently: the welcome screen offers «Escanear el QR de la
  computadora», «Recuperar con mi llave» or «Crear una cuenta nueva».
- Feed previews hydrate in bounded batches and reuse recent previews while scrolling.

### Security
- Approving a new device happens only in the native process after system authentication, with a one-shot grant
  bound to that request; it is not reachable over HTTP, MCP or agent tokens. Existing account keys are never
  deleted when a device joins another account; they are kept aside in the vault.

This release also ships the changes listed under 0.15.5 and 0.15.4, which were not published separately.

## [0.15.5] - 2026-12-28

### Performance

- Limit mounted chat history to 120 messages with overlapping pages, full-history search and anchored navigation.
- Bound video warmup to three entries, cancel discarded downloads and enforce the size limit while streaming.
- Add repeatable Electron chat and macOS launch benchmarks.

## [0.15.4] - 2026-12-28

### Fixed
- Browser registration now checks local key storage before claiming a nickname. Forgetting a browser requires confirmation for each account.
- Desktop sign-out stops the service and requires system authentication to reconnect. Failed window loads get a bounded retry.
- File imports roll back on persistence failure. Android approvals expire after a minute. Phrase validation matches the core.
- Installer delivery reports authorization errors without printing the server response.

### Added
- **Explicit dual-network deployment (`Test` vs `Main`):** `infra/relay/wrangler.jsonc` now defines `env.staging`
  (`via-relay-staging`, `VIA_ACCOUNT_TTL_DAYS=30`) alongside production `via-relay`, paired with `relay:deploy:staging`,
  `relay:deploy:prod` and `pages:deploy:staging` scripts. `scripts/build-pages.mjs` supports `VIA_PAGES_ENV=staging`
  (allowing `via-p2p-staging.pages.dev` in CORS and failing closed without `VIA_PAGES_RELAY_TOKEN`). Documented in
  [Test network](docs/test-network.md) and [Releasing](docs/maintainers/releasing.md).

### Fixed
- **Android test-network parity:** `InviteLink.networkOf` checks the network of HTTPS and `via://…?network=` invite
  links so *Vía* and *Vía Pruebas* reject cross-network invites instead of looking them up on the wrong directory;
  *Vía Pruebas* now prefixes all remaining notification titles (chat, file, download and update notifications) with
  `PRUEBAS · `.

## [0.15.3] - 2026-12-20

### Added
- **One-tap approval cards:** agent approval requests from assistant hosts render as a card with who asked,
  what the agent may do, folders, budget, risks and the exact task. **Aprobar** asks for Touch ID on macOS or the phone
  lock (fingerprint, face or PIN) on Android before sending; **Rechazar** declines. Buttons appear only on the account's
  own devices; long tasks must be read to the end first, and cards too long to show whole cannot be approved with a tap.
  Answers carry a hash of the text shown so the host can refuse a mismatched card.
- **Labs switch in Ajustes (off by default):** unfinished features, starting with group hooks and programmable
  reactions, are hidden unless Labs is turned on.

### Changed
- Notes sent from another device of the same account into a channel this device hosts are stamped as the account's own
  messages (the device is authenticated by its signed key in the account's device map).

## [0.15.2] - 2026-12-13

### Fixed
- **Hardened call lifecycle across Android and the v2 screen:** answering locally cancels the native ring timeout and marks
  the call answered on every accept path; native hangups name their call id and reason so another call id or a late
  reject never ends an active call; rings without a call id never ring natively; and every call end logs one
  content-free line with sanitized ids and its reason (including local decline). Covered by Java/Node interop tests
  (`CallLifecycle` and `test/java-interop/call-interop.mjs`).
- **Agent host:** `Router.sweep()` raises `anonFloor` only when the directory is unreachable, and `Router.bound()`
  respects it in its loop so mid-sweep bursts are swept cleanly without extra lookup passes while offline.

## [0.15.1] - 2026-12-13

### Fixed
- **Android rings again for an incoming call:** each repeat of the caller's ring (every ~2.5 s) restarted the tone
  and removed and re-posted the call notification, because some phones report the tone as not playing while it
  plays. The phone stayed silent and the notification blinked. A repeat of the call already ringing now leaves the
  tone, the notification and the 50 s timeout as they are.

### Added
- **Agent host:** a host can add its own operations to the ring socket (`socketOps`); they get the same network
  check and rate limit as `ring`. See [Agent host](docs/agent-host.md).

## [0.15.0] - 2026-12-12

Public beta. Earlier builds were 1.x preview builds.

> **Coming from a 1.x preview build? Update all your devices together.** Those builds and 0.15 do not find
> each other on the local network. On Android, 0.15 does not install over a 1.x APK: uninstall the preview once,
> then install 0.15. Uninstalling deletes what that phone keeps (its chats, contacts and device key), so link it to
> your other devices again afterwards. macOS builds are for Apple Silicon only.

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
- **Agent host:** run your own AI agent as a Vía contact (`scripts/agent-host/`). A headless core holds a device of
  the agent's own account; it answers only its owner, recognised by account key and never by name, and gives anyone
  else one canned reply. It keeps its own memory across restarts, a daily budget, rate limits and a `STOP` kill switch,
  logs no message content, and uses a durable login token kept in a 0600 file. The bundled brain runs the `claude`
  CLI with no tools; you can plug in your own. Set up with `--register` or `--adopt`, `--owner`, `login.sh` and a
  launchd install. The core gains two options for it, `joinedAccount` and `autoAcceptFiles`. See
  [Agent host](docs/agent-host.md).

### Changed
- **Anyone who knows your `@nick` can call you by default.** *Llamadas solo de contactos* is now off unless you turn
  it on; a setting you already chose is kept.
- **Local network protocol:** requests between devices are signed under `x-via-*` headers and discovery announces
  itself as `via-v1`, so the 1.x preview builds and 0.15 do not see each other on the LAN. Update them together.
- **Nearby discovery stays on your network:** the relay lists you only to devices behind the same public IP address.
  Being seen by people within about 70 km is a separate setting, off by default; it shares only your display name,
  `@nick` and public key, and the area comes from Cloudflare's geolocation of your connection, never from the app.
- **Agent roles and limits are enforced:** an integration is created as reader, editor or operator, and the core turns
  that role into its permissions. Its limit of 30, 60, 120 or 300 requests per minute (120 by default) is enforced on
  every call to the agent API. See [MCP and CLI](docs/mcp.md).
- **Android release APKs are signed with the project's release key,** on the maintainer's computer instead of in CI.
  APKs of the 1.x preview builds were signed with a debug key, so Android will not update them in place: reinstall
  once (see the note above).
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
- **Agent host:** a stranger that only says hello no longer keeps a peer until the next six-hourly sweep: once more
  than 20 unknown devices pile up, the host sweeps at once (only devices the directory proves are not the owner's).
  The sweep also drops what a stranger device wrote into a shared `@nick` conversation before the host was listening;
  the owner's and the agent's own messages stay.
- **Groups:** a change (accepting, editing, a new key) no longer fails with "Versión fuera de orden" when another
  member's version arrives while it is being built; it is built again on top of that version. On desktop, a version
  mailed by a member that never reached the relay, arriving while my change was being stored there, no longer leaves
  my device on that member's version: the one the relay stored (mine) takes its place, with its key.
- **Android:** the label of an unverified call keeps at most two combining marks in a row, so a stack of them cannot
  swell the ring's title; bidi isolates, line and paragraph separators and U+FEFF are covered by its tests.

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
