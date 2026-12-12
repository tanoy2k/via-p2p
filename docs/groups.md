# Groups

A group keeps working while its creator is offline. Its members are **people** (accounts), not devices: each member's
devices come from the signed map of their account ([Identity](identity.md)), so when someone adds a phone, the phone
receives the group too. A message to the group reaches everyone, and **every receiving device enforces the
permissions** from the group's signed state.

This is the first phase of groups. The code is `core/group-state.js` and `core/groups.js` in the Node core (desktop),
and `GroupState.java` / `Groups.java` on Android. The state rules (`group-state.js` / `GroupState.java`) are checked
against the same vectors. The web app does not take part in groups yet.

## 1. Who sees what

| Who | Sees |
| --- | --- |
| Members | name, members, roles, messages |
| Relay | one opaque `slot` per group key, encrypted versions, sizes, which device writes each slot, and who leaves envelopes for whom |
| Someone who left or was removed | what they received until then; nothing new |

The relay does **not** see names or members in the stored state. From traffic (one sender leaving N envelopes at
once) it can still infer who is with whom, and since a key change writes to the old slot and then opens the new one
from the same device, it can link two slots of the same group by writer and timing. Hiding the sender is out of scope
for this phase.

## 2. Group state

Canonical JSON (`canonical()` in `core/account-map.js`: sorted keys, no whitespace):

```text
state = {
  v: 1,
  group:    hex sha256 — the group id,
  nonce:    b64url(16 bytes) — random at creation, the same in every version,
  version:  integer ≥ 1,
  prev:     "" in version 1; otherwise the stateHash of the previous version,
  name:     text, 1–60 characters,
  owner:    accountId of the owner (fixed forever),
  epoch:    integer ≥ 1,
  writeKey: Ed25519 SPKI (base64, exactly 44 bytes) of this epoch's write key,
  rekey:    true from when someone leaves until an admin changes the key,
  members:  [{ account, nick, role, status }] sorted by account, no duplicates, 1–25,
  ts:       ms
}
role   ∈ owner | admin | writer | reader
status ∈ invited | joined

groupId   = sha256hex("via-group-id-v1\n" + owner + "\n" + nonce)
message   = "via-group-state-v1\n" + canonical(state)
stateHash = sha256hex(message)
```

`accountId` is the hex `sha256` of the account key's SPKI. The group pins the **accountId**, not just the `@nick`: if
someone takes over the nick with another account, they do not inherit the group.

The `nick` is for display only and **is not trusted on its own**: before showing or sending anything to a member,
each device fetches that `@nick`'s map from the directory and checks that its account matches `account`. If it does
not, that member receives nothing.

### Signature

```text
signed = { state, by: { key: Ed25519 SPKI of the signing device, map: that account's signed map }, sig }
sig    = Ed25519(device) over message
```

A **device** signs, not the account (the account key is not on every device). The verifier checks that
`verifyDeviceMap(by.map)` is valid, that `by.key` is in that map with `alg: ed25519`, that `sig` is valid, and takes
`signer = keyId(by.map.map.account)`. There is no shared admin key: it could not be taken away from one person.

**Newer maps.** An old version may be signed under an older map (the person added a phone later). It is valid if
`by.key` is still in the newest map I know for that account. If the account has **removed** that device since, the
version is valid only if a later version signed by an `owner` or `admin` with a current device continues it; it is
never accepted as the latest. No `minVersion` is required of each step's map (that would break catching up).

## 3. Rules for each version

**Version 1 (creation):** `prev = ""`, `epoch = 1`, `rekey = false`, a correct `groupId`, signed by the owner with
the nick from their map, the owner listed as `{ role: owner, status: joined }` and everyone else as `invited`.

**Version N+1 over N:** same `group`, `nonce` and `owner`; `version = N + 1`; `prev = stateHash(N)`; exactly one
`owner`, who is the owner and is `joined`. Depending on who signs:

1. **Leave** (or decline an invitation): the signer, who is not the owner, disappears from `members`, `rekey` becomes
   `true` and nothing else changes, **not even the group key**: whoever leaves must not learn the next secret. Valid
   even if no admin signs it. While `rekey` is `true`, the only valid edit is the one that changes the key (and sets it
   back to `false`); the first admin who sees the departure publishes it.
2. **My nick:** only the signer's `nick` changes, to the one in their map. Nobody changes someone else's nick.
3. **Accept:** the signer was `invited`; the only change is their `status` to `joined`. Without a signed consent,
   nobody starts receiving messages.
4. **Edit:** the signer is an `owner` or `admin` and is `joined`:
   - new members enter as `invited`, never `joined`;
   - the owner cannot be removed or changed;
   - only the owner appoints, removes or changes admins;
   - an admin does not change an existing member's `status` or `nick`;
   - the `name` may change.

**Key:** `epoch` stays the same (and so does `writeKey`) or goes up by 1 with a new `writeKey`. Only an admin raises it.
**If an admin removes someone, the key changes in that same version; if someone leaves, in the next one.** An admin can
also raise it without removing anyone (for example, when a member removed a device from their account).

Nobody accepts a lower or different version than the one they have: only descendants verified step by step from
their last known version.

## 4. Group key

(In the code this is the `epoch`: the number of the current key. It goes up by 1 on every key change.)

Each key has a random 32-byte secret, distributed **pairwise** (sealed into each device's relay mailbox) to the
devices of the members who remain. When the key changes, whoever left does not receive the new one.

```text
ikm = secret; salt = 32 zero bytes
stateKey  = HKDF-SHA-256(ikm, salt, "via-group-state-key-v1\n" + group + "\n" + epoch, 32)
writeSeed = HKDF-SHA-256(ikm, salt, "via-group-write-v1\n"     + group + "\n" + epoch, 32)
slotSeed  = HKDF-SHA-256(ikm, salt, "via-group-slot-v1\n"      + group + "\n" + epoch, 32)
writeKey  = SPKI of the Ed25519 key with seed writeSeed
slot      = sha256hex("via-group-slot-v2\n" + b64url(slotSeed))
```

A receiver checks that the derived `writeKey` matches the state for that epoch: the secret is bound to the signed
state, so nobody can slip in a fake one.

## 5. Relay: the latest versions, encrypted, one slot per key

Each key lives in its own `slot` (section 4). The versions of one key are stored in its slot, encrypted with its
`stateKey`. Someone who left or was removed does not know the new secret, so they cannot compute the next slot, read
it or occupy it. The slot names do not link two keys of the same group, but the relay can link them by writer and
timing (section 1).

```text
blob = { iv: b64url(12 bytes), ct: b64url(AES-256-GCM(stateKey, iv,
                                         aad = "via-group-blob-v1\n" + slot + "\n" + version,
                                         canonical(signed))) }
put  = Ed25519(writeKey of the group key) over
       "via-group-put-v2\n" + slot + "\n" + version + "\n" + sha256b64url(canonical(blob)) + "\n" + writeKey
```

| Frame | The relay |
| --- | --- |
| `{ type: 'group.put', slot, version, blob, writeKey, sig }` | `writeKey` must be a 44-byte Ed25519 SPKI. If the slot is empty, it creates it with that `writeKey` at **any** version and checks `sig` with it (it is the first version of a key). Otherwise it requires the same `writeKey`, `version = head + 1` (compare-and-swap) and a valid `sig`. Replies `{ type: 'group.stored', slot, version, ok, reason?, head? }` (`conflict`, `auth`, `size`, `rate`, `quota`) |
| `{ type: 'group.get', slot, from }` | `{ type: 'group.chain', slot, head, items: [{ version, blob }] }` with the versions above `from` (it keeps the last 32 per slot) |

The relay only stops garbage and orders races between two admins (the loser rebases and retries); **it does not
authorize**: each member does, by verifying the chain. A `blob` is at most 48 KB. Each device can create at most 20
slots per day. A slot nobody wrote to for 90 days is deleted.

Remaining limit: within one key, someone who left on their own (and still has the secret until an admin changes the
key) can occupy the next version of that key's slot with garbage. Members discard it (it does not verify), the state
keeps travelling pairwise (section 6), and as soon as an admin changes the key the group moves to a slot that person
does not know.

## 6. Pairwise operations (through the mailbox)

These join the [mailbox](mailbox.md) operations:

| op | body | A device accepts it if… |
| --- | --- | --- |
| `group.state` | `{ group, chain: [signed…], more }`: a page of at most 40,000 bytes of chain JSON and 64 versions, so it fits in one envelope; `more: true` if versions remain | the chain verifies from what I have (or from v1 for an invitation) |
| `group.fetch` | `{ group, from }`: ask any member for the versions above `from` | the sender is a member; I answer with pages of `group.state` |
| `group.key` | `{ group, epoch, secret }` | the sender is a `joined` member and the derived `writeKey` matches the state |
| `group.message` | `{ group, version, hash, account, id, ctr, text, ts }` | see section 7 |

Each device keeps the full chain of its groups; the relay keeps only the last 32 versions per slot. A device that falls
further behind, or a new invitee, asks any member for what is missing with `group.fetch`.

Inviting means sending `group.state` + `group.key` to the invitee's devices. **By default only invitations from
contacts are accepted**, and what counts is **who signed the version that added me**, not who forwarded the chain;
anything else is dropped silently. A group can be blocked: its operations are ignored.

## 7. Messages

The sender seals the message **for each device** of each `joined` member (except its own) into that device's relay
mailbox. The devices come from each account's map, refreshed from the directory when the cached copy is older than
10 minutes (and, on receipt, when the sealing device is not in the cached map), always with `minVersion` set to the
highest version seen for that account.

The receiver accepts it if:

- the device that sealed the envelope (`pk`) is in the verified map of `account`;
- `group` is a group where I am `joined` and that I have not blocked;
- `account` may write (`joined`, with role `owner`, `admin` or `writer`; `reader`s do not write) **both in the cited
  version (`version` and `hash`) and in the latest one I have**: if they were removed or demoted to reader, their late
  messages stop counting;
- the cited version was replaced no more than 7 days ago, **measured by when I received its replacement** (not by the
  state's `ts`, which the signer sets);
- I have not seen `(group, device, id)` before, and `ctr` is not more than 1000 below the highest I have seen from that
  device (the mailbox does not guarantee order, so strictly increasing is not required); I keep at most 5000 ids per
  device.

If the message cites a version higher than mine, I fetch the chain first (relay or the sender's `group.state`).
Messages are ordered by `ts` and, within one device, by `ctr`.

**New members do not see earlier history.** Removing someone does not erase what they already received.

## 8. My other devices

My other devices are in my map, so every new version, key and message reaches them too (not this device). A device I
linked after the group existed receives, once, from any of my devices, the whole chain and the current group key
(`group.state` + `group.key`; the invitation is valid because a device of my own account sends it). If that delivery
is lost, account sync announces that the group exists (`group.ref`, without chain or keys) and the device that lacks
it asks again ([Sync](sync.md#groups)). The conversation `group:<id>` travels through account sync like any chat,
identified by the message id all copies share, so it does not duplicate what arrives directly. Any of my devices can
write; receivers deduplicate by id.

If two people change the group at the same time, the relay accepts the first; the other fetches the new version and
rebuilds its change on top (up to 3 attempts) before reporting an error. A change counts only once the relay has
stored it. A key change is stored first in the old key's slot (where it is ordered against any other change) and then
opens the new key's slot; the new key is saved on the device before the first step, in case the app closes halfway.
A device that did not receive a key asks the members (`group.fetch`), who forward it if it is still in the group.

Known limit: if someone who has the key fills the relay slot with garbage, an owner or admin moves to a new key without
going through that slot. If two admins do this at the same time the group can end up in two versions; this requires a
member to be attacking the group and is resolved by removing them and creating the group again.

## 9. Limits

- 25 people per group in this phase.
- Group envelopes a device deposits in other devices' mailboxes have their own daily quota on the relay, so they never
  push out 1:1 messages or `account.sync`. Writes to group slots count against the device's main quota.
- Groups carry text only (up to 4,000 characters per message) in this phase; the app blocks attachments in groups.
- Older device-hosted channels (`core/channels.js`) stay as they are, without migration.

## 10. Test vectors

`test/vectors/group-state.json` (generated by `scripts/gen-group-vectors.mjs`) has fixed keys and:

- a valid chain of 7 versions (create, accept, edit, decline, change key, appoint admin, remove);
- extra valid steps: changing one's own nick, and names with emoji, a control character, U+2028 and a lone surrogate;
- 26 steps that must fail, each with its exact error message;
- newer maps: a device that stays, a device removed but confirmed later, and a latest version signed by a removed
  device;
- raw JSON with numbers `3.0`, `3e0` and above 2^53;
- keys, the slot per key, the relay blob and the `put` signature.

`test/group-state.test.js` checks them with `core/group-state.js`, and the Java harness (`npm run test:java`) with
`GroupState.java`: both must give the same result, the same error and the same `stateHash`, `groupId`, `slot`,
`stateKey` and `writeKey`.
