# Sync: one account, every device

The goal: every device of an account shows **the same conversations, contacts, groups and channels**: the person is
what counts, not the device. Desktop and Android mirror all four; the web app mirrors conversations and contacts only
(it does not take part in groups or mirror channels yet, and skips the log entries of `group:<id>` conversations).
Unlike a cloud messenger, the relay does not keep your history: **your devices mirror each other** over the same sealed
sessions they use for everything else (see [Cryptography](cryptography.md#relay-sessions)), and through the
[mailbox](mailbox.md) when one of them is offline.

Files are not mirrored: a file is sent to specific devices and stays there (see [Files](#6-files)).

This builds on [Identity](identity.md): the account key and the signed map of up to five devices. The code is in
`core/account-sync.js` (the log, also used by the browser) and `core/device-sync.js` (desktop), `DeviceSync.java` on
Android, and `renderer/v2/modules/browser-core.js` in the browser.

## 1. A conversation is a person

- Conversation key `conv`:
  - the `@nick` when the contact has one;
  - otherwise the contact's device id (older contacts without a `@nick`).
- Each message stores `conv` as well as `peerId`, the specific device it came from or went to.
- The interface groups by `conv`: a contact with three devices is **one** chat.
- My own devices are not grouped: each appears on its own, so I can send to a specific one.

## 2. Global message id

- `gid` is the id that travels on the wire: `m.id` for outgoing messages, `m.remoteId` for incoming ones.
- All devices of an account deduplicate by `gid` (and `conv`).

## 3. Sending to a person (fan-out)

- To a `@nick`, the **same** `chat.message` (same `id`) goes to every device of that person that can be reached (the
  Ed25519 devices in their signed map; for older contacts, their single device).
- A message counts as **delivered** once at least one device accepts it. The others are retried while any device is
  still pending, for up to 24 hours.
- The outgoing message reaches **my** other devices through sync (section 4), not through fan-out.

## 4. Sync between my devices

Only between devices listed in the **same signed map**, verified against the account key.

### The log

Each device keeps an append-only log:

```text
{ dev: <deviceId>, seq: <increasing integer per device>, at: <ms>, op: <string>, data: {...} }
```

- `deviceId` is the hex `sha256` of the device key's SPKI (the same `id` as in the map).
- A device writes entries only under its own `dev`; it stores other devices' entries as received (transitivity).
- `seen = { deviceId: maxSeq }` records what I already have from each author.

### Operations

| op | data | effect (idempotent) |
| --- | --- | --- |
| `msg.put` | `{ conv, gid, dir: 'in'\|'out', text, kind, at, author, replyTo?, readAt? }` | create the message if that `gid` is not in `conv` |
| `msg.del` | `{ conv, gid }` | delete it |
| `msg.react` | `{ conv, gid, reactions: { self?, peer? } }` | replace the message's reactions (`self` is the account) |
| `msg.read` | `{ conv, gid }` | mark the incoming message read (the device that read it sends the receipt to the contact) |
| `contact.put` | `{ conv, nick?, name, publicKey? }` | add the contact: a `@nick` is resolved through the directory (signed map); without a nick, its `publicKey` comes along. Matched by `conv` (and key), never by name |
| `contact.del` | `{ conv }` | remove the contact |
| `group.ref` | `{ gid, version, status, blocked }` | this device has the group; if I do not have it, or not its key, I ask that device for it (see "Groups"). If it blocked the group, I block it |
| `group.del` | `{ gid, version }` | that device deleted the group at that version: I delete it and keep a tombstone, unless I have a higher version |
| `channel.put` | `{ host, channelId, name, description, color, visibility, broadcastMode, rooms, at }` | a channel hosted by `host`: create or update my copy (see "Channels") |
| `channel.del` | `{ host, channelId }` | the host deleted the channel: remove my copy |

A device that does not know an `op` stops at that author (each author's entries must arrive in order). A new `op`
therefore ships in every core at the same time: Node (`core/account-sync.js`) and Android (`DeviceSync.java`).

### Protocol (`account.sync`, sealed request and response)

- Request: `{ have: seen, entries: [...what the other side lacks], limit?, floor?, want?, reemit? }` (push and pull
  in one request). `limit` is optional; the responder defaults to and caps at 200 entries.
- Response: `{ entries: [...], more: bool, seen, floor? }`: the responder's entries with `seq > have[dev]`, ordered by
  `(dev, seq)`, cut at about 30 KB of entries. `more: true` means ask again.
- `floor`, `want` and `reemit` are described under "Trimmed log" and "Groups". Older devices ignore them, and so does
  the web app.
- Each device pulls from each of its own devices that is online: when the session connects, every 30 seconds, and
  right after a local change. The desktop also tries a device it has not reached for 2 minutes; that failed round is
  what triggers the mailbox fallback below.
- The responder checks that the requester is one of the account's devices; otherwise it refuses.
- If a round with one of my devices fails, an `account.sync` with what it is missing is sealed into its
  [mailbox](mailbox.md) (about 30 KB per envelope), so it catches up even if the device that wrote it is off by then.

### Detecting changes and first run

- Each device compares its state with what it already logged (`known` by `conv|gid`, a fingerprint of reactions, read
  state; contacts by `conv`). Anything new becomes an entry. Existing history is therefore logged the first time, and
  no edit path needs its own hook.
- What arrives through sync is marked as already logged, so it does not echo back.
- Conversations with my own devices and the clipboard are not synced.
- Only a device that actually had something can log its deletion (`held`): a contact or group I only know about through
  sync is not deleted on the others just because it is missing here.

### Groups

- The log is stored **in the clear on each device's disk** and each device forwards it to the others. So for groups only
  a reference (`group.ref`) travels in the log, **never** the signed chain or the keys. Those still travel sealed,
  device to device, as `group.state` and `group.key` ([Groups](groups.md#8-my-other-devices)).
- If I receive a `group.ref` for a group I do not have, or have without its key, I note it (`groupWant`) and ask the
  device that announced it in the next round (`want: [gid]`). That device forgets it already sent it and sends the
  whole chain and the current key again, sealed. At most once every 10 minutes per group and device.
- The signed chain is what counts: a `group.ref` never moves my copy forward or back, and a `group.del` for a version
  lower than mine loses (like the `groupGone` tombstone).

### Channels

- A channel lives on the device that hosts it. Only that device logs `channel.put` / `channel.del` for its channels;
  an entry whose `dev` is not the `host` is ignored.
- My other devices create a copy (as when joining a public channel, but without an invitation) and ask the host for
  the content: on the local network or, otherwise, sealed through the relay (`channel.rpc`).
- The host lets my devices in as **owner** without a member row: it decides on every request by checking the
  account's signed map, and stores nothing. A device removed from the map loses access on its next request.
- These **never** travel through the log: the public link (`publicToken`), hook webhooks, bridge credentials, members
  and permissions, recent actions, integrations (`agents`) or `tokenHash`.
- Not replicated: the private notes channel (`personal`), each device's Vía Messenger channel, and other people's
  channels.
- Not done yet: the full history of a channel for reading without the host. Today the copy shows what the host serves
  (its last 50 notes) when it is reachable; channel messages do not travel as `msg.put`.

### Trimmed log

- Each device keeps at most 20,000 entries and drops the oldest. Without care, a newly linked device would wait forever
  for entry 1 of an author that no device still has.
- So if the oldest entry I keep from an author is newer than what the other side has, I say so (`floor: { dev: seq }`)
  and the other side starts from there (exactly that entry, never later).
- The side that had to skip asks the one that gave the `floor` to log again what it has (`reemit: true`): its
  contacts, groups and channels go out again. Message history from before the trim is not recovered.

## 5. Linking a device with a QR code

1. The new device (for example, the web app) requests a challenge and shows the QR
   `via://web-login?id=<id>&code=<code>&host=<site that showed it>&wid=<address>&wpub=<SPKI Ed25519 b64url>&wname=<name>`.
   The key is the new device's own (in the browser, a non-extractable Ed25519 key kept in IndexedDB).
2. A device of the account that holds the **account key** scans it, signs map version `v + 1` with the new device
   (five at most), publishes it and treats the new device as its own.
3. Only then does it approve the challenge, with the minimum: `{ id, code, peerId, publicKey, nick, person, device,
   linked: true }`. The approval carries **no** contacts, channels or tokens: it travels through the web host and the
   relay, which must not see them.
4. The new device, seeing `linked`, looks up the directory, **verifies the signed map and that it includes its own
   key**, and only then adopts the account. A forged approval (from someone without the account key) cannot put it
   into any account. From then on, sync (section 4) brings history and contacts, end-to-end encrypted.

## 6. Files

Sync does not mirror files: `msg.put` carries the text of a message and no attachments. A file is a transfer to a
device you choose. In a chat with a person who has several devices, you can send it to the device the core picks, to
one specific device, or to all of them; only the chosen devices get a copy.
