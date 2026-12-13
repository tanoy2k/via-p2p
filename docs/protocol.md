# Protocol: what travels on the wire

This page describes the messages Vía devices exchange today: on the local network, through the relay, and with the
relay itself. Where the code and this page disagree, the code and its tests decide, and this page should be fixed.
The cryptography behind each step is in [Cryptography](cryptography.md); the formats that sit on top of these
transports have their own specs: [Identity](identity.md), [Sync](sync.md), [Groups](groups.md) and
[Mailbox](mailbox.md).

| Path | Format | Code |
| --- | --- | --- |
| LAN discovery | UDP JSON announcements, multicast and broadcast | `core/service.js`, `ViaService.java` |
| LAN requests | HTTPS with pinned certificates, requests signed with the device key | `core/transport.js`, `core/peer-routes.js` |
| Relay connection | WebSocket, subprotocol `via.v1`, JSON text frames | `core/remote.js`, `infra/relay/worker.js` |
| Relay sessions | JSON envelopes sealed with AES-256-GCM | `core/remote-crypto.js`, `renderer/web-relay.js`, `RemoteCrypto.java` |
| Relay file transfer | Chunked requests inside a sealed session | `core/remote.js`, `core/wire-v2.js` |
| Mailbox and group slots | Relay frames (`mailbox.*`, `group.*`) | `core/mailbox.js`, `core/groups.js`, `infra/relay/worker.js` |
| Call signalling | WebSocket room on the relay | `renderer/v2/v2.js`, `infra/relay/worker.js` |

All of it is JSON. Vía has no binary framing today. (`core/wire-v2.js` and `core/wire-v2-session.js` keep their names
from an earlier binary-protocol prototype that was removed; they now hold only the sliding window and the adaptive
keepalive described below.)

## 1. Local network

### Discovery

A desktop core announces itself every 2 seconds on UDP port `47438`, to the multicast group `239.255.47.37` (TTL 1)
and to the broadcast address of each IPv4 interface. Android sends the same announcement on its service tick (every 2
seconds while the app is in use, less often in the background). The announcement is unsigned JSON:

```json
{ "app": "via-v1", "id": "<device id>", "name": "<device name>", "platform": "darwin",
  "handle": "<@nick>", "person": "<display name>", "port": 47437 }
```

A test-network device adds `"network": "canary"` (see [Test network](test-network.md)). Receivers ignore other `app`
values, packets over 1 KiB and devices of the other network. An announcement only offers an address: identity is
checked by TLS pinning and request signatures. The same details also go to the relay's nearby list (see
[section 8](#8-other-relay-routes)); turning off nearby discovery in the settings stops both.

The relay's nearby list (`POST /v1/web/nearby`, every 15 seconds) groups devices by the public IP address Cloudflare
sees for the request, and answers with the other devices of that network, LAN address and port included. With
`"area": true` in the body (sent only while the person has turned on "Mostrarme a personas a menos de 70 km"), the
relay also lists the device's display name, `@nick` and public key, under its relay address as id, to other devices
that sent `"area": true` and that Cloudflare geolocates (`request.cf` latitude and longitude, rounded to 0.1°) within
about 70 km; those entries carry `"proximity": "area"`, never a LAN address, port, platform or device id, and an
answer carries at most 20 of them. The first post after the person turns it off carries `"leaveArea": true`, and
`"discoverable": false` with the public key leaves both lists. Client-sent location (headers or body fields) is
ignored. Entries last 65 seconds.

### Requests between devices

Devices talk over HTTPS to `/peer/*` routes on TCP port `47437` (another free port if that one is taken). Each device
has a self-signed P-256 certificate; once two devices are paired, each pins the other's certificate by its SHA-256
fingerprint and refuses any other.

Every request is signed with the sender's Ed25519 device key in these headers:

| Header | Value |
| --- | --- |
| `x-via-device` | Sender's device id |
| `x-via-time` | Milliseconds since the epoch |
| `x-via-nonce` | 32 random bytes, base64url |
| `x-via-hash` | SHA-256 (hex) of the body, or of the file being uploaded |
| `x-via-signature` | Ed25519 over `METHOD\nPATH\ntime\nnonce\nhash` |

The receiver accepts the request only from a paired device, with a timestamp within 60 seconds, a nonce it has not
seen in the last 2 minutes, and a matching body hash. Files go in one streamed request (up to 5 GiB) and are checked
against their SHA-256 before they are shown.

## 2. Relay connection

A device opens `wss://<relay>/v1/connect/<address>`, where `<address>` is the SHA-256 (hex) of its Ed25519 public key
in SPKI DER form, with two WebSocket subprotocols: `via.v1` and `token.<relay access token>`. The access token is
public: it limits use of the relay, it does not authenticate anyone.

1. The relay sends `{"type":"challenge","nonce":"…"}`.
2. Within 15 seconds the device answers with
   `{"type":"auth","publicKey":"<SPKI, base64url>","signature":"…","allowed":[…],"allowAnonymous":true}`. The signature
   is Ed25519 over `via-relay-auth-v1\n<address>\n<nonce>`; `allowed` lists up to 100 addresses (the device's
   contacts and own devices) it accepts traffic from; with `allowAnonymous: false` it accepts nothing else.
3. The relay checks that the key hashes to the address and that the signature is valid, closes any older connection
   of the same device, and answers `{"type":"ready","caps":["mailbox1","groups1"]}`. Clients use the mailbox and group
   slots only when the relay lists them.

Then:

- `{"type":"relay","to":"<address>","payload":{…}}` forwards `payload` to that device, which receives
  `{"type":"relay","from":"<sender address>","payload":{…}}`. The relay delivers only to a connected device; a packet
  for a device that is not connected is dropped, and the sender keeps the message pending, retries later, or seals it
  into the mailbox.
- Text frames `ping` / `pong` keep the connection alive.
- `{"type":"limited"}` means the device used up its daily quota; the client stops until the next UTC day.

Frames larger than 61,440 bytes close the connection. Each address accepts at most three simultaneous WebSockets.

### Pairing through the relay

Pairing offers and acceptances travel as unsealed relay payloads, signed with the device key: `pair.offer` signs
`via-pair-offer-v1\n<id>\n<nonce>\n<recipient address>` and `pair.accept` signs
`via-pair-accept-v1\n<id>\n<recipient address>`. Both screens then show the same 12-character code derived from both
keys and the nonce, and the person confirms that they match.

## 3. Sealed sessions

Two devices that are not on the same network talk through sessions sealed end to end; the relay sees only the
envelope. The cryptography is in [Cryptography](cryptography.md#relay-sessions); this is the message flow.

**Hello.** Each side sends a `hello` payload through the relay:

```json
{ "type": "hello", "from": "<id>", "to": "<id>", "sid": "<uuid>", "key": "<P-256 public key>", "at": 0,
  "caps": ["pq1"], "pq": { "ek": "…", "target": "…", "ct": "…", "ok": true }, "signature": "…",
  "fromPublicKey": "…", "fromName": "…", "fromAlias": "…", "fromPlatform": "…", "fromHandle": "…",
  "fromPerson": "…", "fromSecured": false }
```

The signature (Ed25519, device key) covers `via-remote-hello-v1\nfrom\nto\nsid\nkey\nat`, or, when the `pq` block is
present, `via-remote-hello-v2\n…` with the hashes of the ML-KEM key and ciphertext added. `caps` is an unsigned hint;
the `from*` fields describe the device for the other side's contact list and are **not** encrypted. A hello older or
newer than 120 seconds is refused. Cores send a hello every 60 seconds to each known device (contacts' and their own)
that is not reachable on the LAN.

**Envelope.** Everything else is a sealed packet:

```json
{ "type": "sealed", "from": "…", "to": "…", "sid": "<my session>", "target": "<their session>",
  "id": "<uuid>", "at": 0, "pq": 1, "iv": "…", "data": "<AES-256-GCM ciphertext and tag>" }
```

The additional authenticated data binds `from`, `to`, `sid`, `target`, `id`, `at` and the `pq` flag. A packet older or
newer than 120 seconds, or whose `id` was already seen, is dropped.

**Requests.** Inside an envelope, devices exchange `{"kind":"request","id","op","body"}` and
`{"kind":"response","id","body"}` (or `"error"`). A request times out after 12 seconds; a device keeps at most 24
requests in flight and answers a repeated request id from a 2-minute cache. Operations:

| Area | `op` |
| --- | --- |
| Chat | `chat.message`, `chat.receipts`, `chat.delivered`, `chat.delete`, `chat.react`, `chat.pin`, `chat.backfill`, `chat.decision-answer` |
| Account mirror | `account.sync` (see [Sync](sync.md)) |
| Agent approvals | `approval.offer`, `approval.resolve` |
| Channels | `channel.rpc` (invitations, joins, notes and catalog of a channel hosted on another device) |
| Files | `file.offer`, `file.status`, `file.start`, `file.chunk`, `file.finish`, `file.cancel` |

A device first tries the LAN and falls back to the sealed session when the peer is not reachable there.

## 4. File transfer through the relay

A file sent through the relay is limited to 5 MiB. After `file.offer` (name, size, SHA-256) and the recipient's
acceptance, the sender sends `file.start`, then the file in 24 KiB chunks as base64url in `file.chunk` requests, then
`file.finish`. The recipient checks the SHA-256 of the whole file before showing it.

- **Pipelined (desktop to desktop).** `file.start` carries `proto: 2`. A recipient that supports it answers with a
  window of 8 chunks; the sender keeps up to 6–8 chunks in flight (`SlidingWindowSender` in `core/wire-v2.js`). Each
  `file.chunk` answer acknowledges the highest contiguous chunk (`cumChunkIndex`), the next 64 chunks as a bitmap
  (`sackBitmap`, hex) and the receiver's window (`recvWindow`). The window grows by one on clean progress.
- **One chunk at a time** with Android, which does not implement `proto: 2` yet.

A failed chunk request cancels the whole transfer (`file.cancel`); there is no per-chunk retransmission or resume yet.

## 5. Keepalive

The relay connection uses an adaptive keepalive (`AdaptiveKeepalive` in `core/wire-v2-session.js`): no pings while
frames flow; when idle, a ping every 30 seconds for the first 5 minutes, every 2 minutes up to 30 minutes, then every
5 minutes. The connection is considered dead after twice the current interval (at least 90 seconds) without a pong or
traffic.

## 6. Mailbox and group frames

On the same WebSocket, after `ready`:

| Frame | Answer | Purpose |
| --- | --- | --- |
| `mailbox.key` | — | Publish this device's signed mailbox key |
| `mailbox.put` `{to, env, kind}` | `mailbox.stored` `{id, to, ok, reason}` | Deposit a sealed envelope (`kind: "group"` uses the group share) |
| `mailbox.pull` | `mailbox.item` × n, then `mailbox.end` `{count, more}` | Read up to 100 waiting envelopes |
| `mailbox.ack` `{keys}` | — | Delete envelopes that were opened |
| — | `mailbox.new` | The relay announces a new envelope |
| `group.put` `{slot, version, blob, writeKey, sig}` | `group.stored` `{slot, version, ok, reason, head}` | Write the next encrypted version of a group's state |
| `group.get` `{slot, from}` | `group.chain` `{slot, head, items}` | Read versions after `from` |

Anyone with the access token can read a device's published mailbox key at `GET /v1/mailbox/key/<address>`; senders
check its signature against the device key they already know. Formats, limits and rules: [Mailbox](mailbox.md) and
[Groups](groups.md).

## 7. Call signalling

Calls are WebRTC. Offers, answers, ICE candidates and ring/hang-up messages go through a WebSocket room on the relay,
`wss://<relay>/v1/webrtc/<room>`, opened with the same `via.v1` and `token.<access token>` subprotocols. The screen uses
one room per `@nick`. The relay forwards every message to the other sockets in the room, keeps the last `ring` for 35
seconds so a device that joins late still rings, and holds at most 24 sockets per room.

These messages are **not** sealed or signed: anyone who has the public access token and knows a `@nick` can join that
room, ring its devices under any name and read the session descriptions. See
[Cryptography](cryptography.md#calls).

## 8. Other relay routes

HTTP routes on the relay take the access token as `Authorization: Bearer <token>`:

| Route | Purpose |
| --- | --- |
| `/v1/web/account`, `/v1/web/account-recovery`, `/v1/web/directory` | `@nick` directory: signed account claims, lookups, recovery (see [Identity](identity.md)) |
| `/v1/web/challenge`, `/v1/web/approve`, `/v1/web/poll` | Signing a browser in by QR code |
| `/v1/web/nearby` | Nearby discovery through the relay: every 15 seconds a device posts its id, `@nick`, names, platform, public key and LAN address, shown to devices behind the same public IP address; with `area: true` (opt-in) only its display name, `@nick` and public key are also shown to opted-in devices within about 70 km; entries last 65 seconds (see [Discovery](#discovery)) |
| `/v1/web/recover`, `/v1/web/recover-session`, `/v1/web/state`, `/v1/web/action`, `/v1/web/recovery-vault`, `/v1/web/account-peers` | Legacy, closed: answer `410`. Older web versions kept a copy of the account (contacts, channels, text, a phrase-encrypted seed vault) behind them; a request that names an account erases that copy, and a scheduled job erases the rest |
| `/v1/telegram/<id>/*` | Encrypted channel archive (see [Telegram archive](../infra/relay/TELEGRAM.md)) |
| `/v1/ota/android` | Latest Android release published on GitHub |
| `/health` | Relay status (no token) |

## 9. Limits

| Limit | Value |
| --- | --- |
| Relay frame | 61,440 bytes |
| Connections per relay address | 3 |
| Daily relay quota per device | 12,000 messages and 32 MiB, plus a separate group share of 6,000 messages and 16 MiB |
| Sealed request timeout | 12 seconds |
| Hello and envelope clock window | ±120 seconds |
| LAN request clock window | ±60 seconds |
| File through the relay | 5 MiB |
| File on the LAN | 5 GiB |
| Mailbox envelope | 56,000 bytes, kept up to 7 days |
