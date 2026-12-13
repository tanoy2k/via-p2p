# Mailbox: sealed envelopes for offline devices

When a device (a contact's or one of mine) is offline, whatever it could not receive live is **sealed for that
device** and left in its mailbox on the relay for up to 7 days. The device downloads it as soon as it connects. The
relay sees who left an envelope for whom, the size and the time; **never the content**.

This is separate from live relay delivery, which keeps nothing: a packet sent live to a device that is not connected
is dropped, and the sender keeps it pending. See [Connectivity](connectivity.md).

The code is `core/mailbox.js` and `core/mailbox-crypto.js` on desktop, `renderer/web-mailbox.js` in the browser, and
`Mailbox.java` / `MailboxCrypto.java` on Android. The Node and Java code are checked against each other and shared
vectors; the browser code uses the same labels and primitives but is not part of those cross-checks.

## 1. The device's mailbox key

Live sessions use ephemeral keys, so a device that restarted cannot open an old packet. That is why each device also
has a **long-term** mailbox key, hybrid like the sessions:

- X25519 (32 bytes) + ML-KEM-768 (FIPS 203, raw 1184-byte public key).
- Stored with the device's private identity (on desktop as `identity.private.mailbox`, PKCS#8).
- Published signed by the device's Ed25519 key:

```text
{ v: 1, addr, x: b64url(raw X25519), ek: b64url(raw ML-KEM), at, sig }
sig = Ed25519(device) over "via-mailbox-key-v1\n{addr}\n{x}\n{sha256b64url(ek)}\n{at}"
```

A sender fetches it from `GET /v1/mailbox/key/{addr}` and **verifies the signature with the device key it already
knows**: the relay cannot swap it for its own.

Because this key is long-lived, envelopes in the mailbox do **not** have forward secrecy: whoever later obtains a
device's mailbox private key can open envelopes sealed to it that they recorded.

## 2. Envelope

```text
{ v: 1, id: uuid, from, to, at, pk: b64url(sender's Ed25519 SPKI),
  epk: b64url(ephemeral X25519), ct: b64url(ML-KEM ciphertext, 1088 bytes), iv: b64url(12 bytes),
  data: b64url(AES-GCM ciphertext ‖ tag), sig }

ctx  = "via-mailbox-v1\n{from}\n{to}\n{id}\n{at}\n{epk}\n{sha256b64url(ct)}"
key  = HKDF-SHA-256(ikm = X25519(epk, x) ‖ ML-KEM.decaps(ct), salt = 32 zero bytes, info = ctx, 32 bytes)
data = AES-256-GCM(key, iv, aad = ctx, JSON { op, body })
sig  = Ed25519(sender) over "via-mailbox-env-v1\n{ctx}\n{iv}\n{sha256b64url(data)}"
```

- `from` is the hex `sha256` of `pk`. The recipient checks it, verifies `sig`, and accepts chat and sync envelopes
  **only from devices it already knows** (contacts and its own devices). Group envelopes are accepted from any device
  and handed to the groups code, which checks that the sealing device belongs to a member's verified map (group
  members need not be contacts).
- A whole envelope is at most 56,000 bytes (the relay cuts frames at 61,440).
- Allowed operations: `chat.message`, `chat.delete`, `chat.react`, `chat.pin`, `chat.receipts`, `chat.delivered`,
  `account.sync`, and, on desktop and Android only, the group operations `group.state`, `group.fetch`, `group.key`,
  `group.message` ([Groups](groups.md#6-pairwise-operations-through-the-mailbox)). The web app seals and opens only
  the `chat.*` and `account.sync` operations. They are processed as if they had arrived live; replies are discarded.

## 3. Relay frames (over the already authenticated connection)

| Frame from the device | What the relay does |
| --- | --- |
| `{ type: 'mailbox.key', key }` | stores the published key (`key.addr` must be the connected address) |
| `{ type: 'mailbox.put', to, env }` | charges the sender's quota and stores the envelope in `to`'s mailbox; replies `{ type: 'mailbox.stored', id, ok, reason? }` (`invalid`, `no_mailbox`, `full`, `quota`); if `to` is connected, notifies it with `{ type: 'mailbox.new' }` |
| `{ type: 'mailbox.pull' }` | sends up to 100 `{ type: 'mailbox.item', key, env }` and then `{ type: 'mailbox.end', count, more }` |
| `{ type: 'mailbox.ack', keys }` | deletes those envelopes (up to 100 per frame) |

Limits per mailbox: 1000 envelopes and 16 MiB. Group envelopes have their own share (500 envelopes, 8 MiB, at most
100 from one sender), so a busy group never pushes out 1:1 messages or account sync. Every envelope expires after 7 days.

## 4. When it is used

- **Messages:** if live delivery to a device fails, the message is sealed into its mailbox and marked
  `boxed[device]` (not retried or re-deposited for 7 days). It stays `pending` until that device, after processing it,
  sends `chat.delivered { ids }` (live or through the mailbox).
- **Sync between my devices** ([Sync](sync.md)): if a round with one of my devices fails, an `account.sync` with what
  it is missing is left for it (about 30 KB per envelope), so it catches up even if the device that wrote it is off by
  then.
- **Groups:** group states, keys and messages for offline members' devices.
- **On connect:** the device publishes its mailbox key, sends `mailbox.pull`, processes what it gets and confirms with
  `mailbox.ack`.
