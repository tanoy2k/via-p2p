# Architecture

Vía is one product built from a few cooperating pieces: a **core** that owns keys, state and networking; a **screen**
(the user interface) that talks to its core; and a small **relay** on Cloudflare that helps devices find each other
and passes encrypted traffic when they cannot talk directly.

## Components

```mermaid
flowchart TB
    subgraph SCREEN["Screen: renderer/v2 (same UI everywhere)"]
      UI["Chats · groups · channels · calls · media viewer · settings"]
    end

    subgraph CORES["Cores (one per device)"]
      NODE["Node core (core/): desktop, CLI, MCP"]
      JAVA["Java core (android/): Android"]
      BROWSER["Browser core (renderer/v2/modules/browser-core.js): web"]
    end

    subgraph RELAY["Relay: infra/relay (Cloudflare Worker + Durable Objects)"]
      R["Sealed sessions · @nick directory · mailbox · group slots · call signalling"]
    end

    UI <--> NODE
    UI <--> JAVA
    UI <--> BROWSER
    NODE <-->|"LAN (TLS) or relay"| JAVA
    NODE <--> RELAY
    JAVA <--> RELAY
    BROWSER <--> RELAY
```

- **Desktop (Electron):** `app/main.js` starts the Node core and opens the screen from the core's local origin on the
  loopback interface (`http://127.0.0.1:<port>`). The renderer runs sandboxed (`sandbox`, `contextIsolation`, no
  `nodeIntegration`) and reaches the core through a local API protected by a per-session token.
- **Android:** a native Java core runs in a foreground service and the same screen runs in a WebView. The Java code
  that must agree byte for byte with the Node core (account crypto, device sync, group state, mailbox, peer trust,
  invite links) is checked against it on every pull request (`npm run test:java`). The Android relay session code
  (`RemoteCrypto.java`) is not part of that harness yet.
- **Web:** the browser is a device of its own. `browser-core.js` keeps local state in IndexedDB and holds a
  non-extractable Ed25519 key for its sessions. It handles text chats, contacts and the account mirror; it has no LAN
  transport and does not send files, take part in groups or run agents. See [Platforms](platforms.md#web).
- **Relay:** a Cloudflare Worker with Durable Objects. It authenticates devices by signature, forwards sealed
  envelopes, and hosts the `@nick` directory, the mailbox, group state slots, call signalling rooms and nearby
  discovery. It cannot read sealed envelopes. See [SECURITY.md](../SECURITY.md) for what it can see and store.

## Repository map

```text
app/                  Electron main process, preload bridge, MCP server (mcp.js) and CLI (cli.js)
core/                 Node core
  service.js          the core: state, peers, LAN discovery and server, local API wiring
  identity.js         device keys, vault loading, network stamp (production / test network)
  account.js          account key, recovery wrap, device map handling
  account-map.js      signed device map verification (shared with the relay and the browser)
  account-sync.js     sync log between the devices of an account (shared with the browser)
  device-sync.js      mirror of chats, contacts, groups and channels across own devices
  chat.js             conversations, fan-out to a person's devices, receipts
  groups.js           people-based groups; group-state.js validates the signed state chain
  channels.js         channels hosted on one device (roles, rooms, catalog, hooks)
  remote.js           relay client: sessions, file transfer, keepalive, call signalling config
  remote-crypto.js    sealed relay sessions (P-256 ECDH, optional ML-KEM-768, AES-256-GCM)
  wire-v2.js          sliding window for relay file transfer; wire-v2-session.js: adaptive keepalive
  mailbox.js          relay mailbox client; mailbox-crypto.js seals and opens envelopes
  transport.js        LAN requests to peers over HTTPS with certificate pinning
  local-http.js       local server for the screen, the agent API, the bot API and the media proxy
  peer-routes.js      the LAN endpoints other devices call (/peer/*)
  peer-trust.js       what a remote device may claim about itself
  tunnel.js           Cloudflare quick tunnel (cloudflared) for internet share links
  agent-policy.js, coordination.js, hitl-ledger.js, ephemeral-secrets.js   agents, tasks, approvals
  local-vault.js, secret-store.js, system-auth.js keys at rest, OS keychain, biometrics
  backup-vault.js, archive-crypto.js, telegram-archive.js   encrypted backups and archives
  link-preview.js, media-cache.js                 link previews and the media cache
  channel-bridges.js, theme-validator.js          outbound bridges, theme validation
renderer/
  v2/                 the screen (web, desktop and Android)
  landing/            public landing page
  web-relay.js, web-mailbox.js                    browser-side relay sessions and mailbox
  web-share.js, webrtc-p2p.js                     browser-to-browser WebRTC file share and data channel code
  vendor/ml-kem.js                                vendored ML-KEM-768 for the browser
android/              Android app (Java core, foreground services, WebView host)
infra/relay/          Cloudflare Worker: relay, directory, mailbox, group slots, Telegram archive
scripts/              build, install, packaging and test helpers
test/                 Node test suite, shared vectors, Java interop harness
themes/               official themes (via-theme/1)
```

## Routes between devices

A core picks the most direct route it can for each peer. [Connectivity](connectivity.md) has the details and the
limits.

```mermaid
flowchart LR
    A["Device A"]
    L1["1. LAN direct\nHTTPS with pinned certificates"]
    L2["2. WebRTC\ncall media, DTLS-SRTP"]
    L3["3. Relay\nsealed envelopes, nothing stored"]
    L4["4. Mailbox\nsealed envelopes kept up to 7 days"]
    B["Device B"]

    A --> L1 --> B
    A --> L2 --> B
    A -.-> L3 -.-> B
    A -.-> L4 -.-> B
```

1. **LAN direct.** Devices announce themselves on the local network over UDP (multicast and broadcast) and talk over
   HTTPS. Once two devices are paired, each pins the other's TLS certificate.
2. **WebRTC.** Calls use WebRTC media. Call signalling goes through a relay room that is not sealed (see
   [Cryptography](cryptography.md#calls)). Vía uses public STUN servers and no TURN server. Chat and files do not use
   WebRTC today: `renderer/webrtc-p2p.js` has DataChannel code, but no app turns it on.
3. **Relay.** When there is no direct path, envelopes sealed end to end travel through the relay. The relay delivers
   them to the connected device and keeps nothing for offline devices on this path.
4. **Mailbox.** What cannot be delivered live is sealed to the recipient device's long-term mailbox key and left in
   its relay mailbox for up to 7 days. See [Mailbox](mailbox.md).

## File transfer

On the LAN, files go straight between devices over HTTPS (up to 5 GB per file). Through the relay, the sender splits
the file into 24 KiB chunks that travel inside the sealed relay session. Between two desktops the sender keeps up to
eight chunks in flight with a sliding window (`core/wire-v2.js`) and selective acknowledgements; Android sends one
chunk at a time. A chunk that fails cancels the transfer: there is no per-chunk resend or resume yet. A single file
through the relay is limited to 5 MiB. The receiver checks the SHA-256 of the whole file before showing it. The mailbox
does not carry files. See [Protocol](protocol.md#4-file-transfer-through-the-relay).

## Link previews and media cache

- `core/link-preview.js` extracts previews from Open Graph, JSON-LD and HTML media tags, plus chapters and related
  items, using structural rules rather than per-site code.
- `core/media-cache.js` keeps thumbnails and previews on disk for offline use and purges cached videos after three
  days.
- `core/local-http.js` serves the screen with a strict Content-Security-Policy and exposes a media proxy that refuses
  private and local addresses (resolved through DNS) to prevent server-side request forgery.

## Where to go next

- [Connectivity](connectivity.md): route selection and limits.
- [Cryptography](cryptography.md): what protects each layer.
- [Identity](identity.md), [Sync](sync.md), [Groups](groups.md), [Mailbox](mailbox.md): the specs.
- [Platforms](platforms.md): desktop, Android and web specifics.
