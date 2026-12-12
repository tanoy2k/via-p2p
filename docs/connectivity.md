# Connectivity: direct first

**The relay should not carry data when two devices have a direct path.** It is there for:

1. **Signalling:** a few small messages to set up a call or a pairing.
2. **Fallback:** sealed envelopes when the devices are not on the same local network.
3. **The mailbox:** sealed envelopes kept for devices that are offline (see [Mailbox](mailbox.md)).

The core decides per peer: the LAN when the device is reachable there, otherwise a sealed relay session, and the
mailbox when live delivery fails (`core/remote.js`, `core/chat.js`, `core/mailbox.js`).

## The routes

| Route | Path | Through Cloudflare | File limit | When |
| --- | --- | --- | --- | --- |
| **1. LAN direct** | HTTPS between devices, certificates pinned after pairing, signed requests | Nothing | 5 GB per file | Both devices on the same local network |
| **2. Relay session** | Sealed envelopes forwarded by the relay | Encrypted traffic | 5 MiB per file | The devices are not on the same local network |
| **3. Mailbox** | Sealed envelopes stored in the recipient device's mailbox | Encrypted traffic, kept up to 7 days | No files; messages and small operations (≤ 56,000 bytes per envelope) | Live delivery failed, usually because the recipient is offline |

Calls are separate: their media goes over WebRTC (see below).

On route 2, the relay delivers to a connected device and **keeps nothing**: a packet for a device that is not
connected is dropped, and the sender keeps the message pending and retries when the recipient is back (or deposits it
in the recipient's mailbox, route 3). Files are not deposited in the mailbox; a relay transfer needs both devices
online.

## Where each platform stands

- **Desktop and Android** use all three routes for messages, and the LAN or a relay session for files.
- **Web** has no LAN route. It uses relay sessions and the mailbox for text messages and does not send files to other
  devices.
- **Calls** are WebRTC everywhere. Vía configures public STUN servers only and **no TURN server**, so a call between
  two networks behind strict NATs may not connect; there is no relayed fallback for call media today. Call signalling
  uses a relay room protected only by the public relay token and is not sealed, so the relay sees the SDP, including
  IP candidates (see [Cryptography](cryptography.md#calls)).
- **Chat and files over WebRTC** are not used today. `renderer/webrtc-p2p.js` and `renderer/web-relay.js` contain a
  DataChannel transport with sealed signalling, but no app turns it on.

## Optimizations in place

1. **No redundant `hello` through the relay:** when a known device is reachable on the LAN, the core skips the relay
   hello for it (`core/remote.js`).
2. **Batched quota writes on the relay:** each relay object keeps its daily quota counters in memory and writes them
   to storage every 20 messages or 512 KiB, or when the socket closes (`infra/relay/worker.js`).
3. **Pipelined relay transfers between desktops:** up to eight 24 KiB chunks in flight with selective
   acknowledgements (`core/wire-v2.js`). Android sends one chunk at a time.

## Daily limits on the relay

Each device has a daily quota on the relay for what it sends: 12,000 messages and 32 MiB. Group envelopes it deposits
in other devices' mailboxes count against a separate share (6,000 messages and 16 MiB), so group messages never push
out 1:1 messages or account sync; group state writes count against the main quota. Each relay address accepts at most three simultaneous
connections. [Protocol](protocol.md#9-limits) lists the other limits.

## Next steps

- WebRTC DataChannel for chat and files, falling back to the relay if ICE does not connect.
- A TURN option for calls across strict NATs.
- Resending lost chunks and resuming relay transfers.
