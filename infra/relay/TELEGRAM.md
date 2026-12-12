# Telegram as an encrypted archive for a Vía channel

The storage bridge runs in the same Cloudflare Worker as the relay. Each channel archive uses its own Durable Object.
The client encrypts the blocks and the manifest before sending them. The Worker keeps Telegram file identifiers and
an index of snapshots. Private keys stay in the client's vault and in the recovery key the user exports.

## Enable it

1. Create a Telegram bot with BotFather and keep its token as a secret.
2. Create a private Telegram channel and add the bot as an administrator allowed to post documents.
3. From `infra/relay`, run `npx wrangler secret put VIA_TELEGRAM_BOT_TOKEN` and paste the token at the prompt.
   `.dev.vars` works for local tests and is excluded from Git.
4. Run `npm run deploy`.
5. Find the channel's `-100…` identifier. One way: open the channel in Telegram Web (`web.telegram.org/a/`); the
   address ends in that number. The relay does not run a bot that answers in chats.
6. Link the channel: the apps have no screen for this yet. The core's owner action `archive.configure`
   (`{ channelId, chatId }`, where `chatId` is the `-100…` identifier) links a Vía channel hosted on that device; only
   the owner's own session can call it, with a second factor confirmed within the last five minutes.
7. Export the recovery key with the owner action `archive.export-key` (same conditions) and keep it in a password
   manager. The first snapshot and later changes are saved automatically while Vía is open.

The Worker checks that the destination is a private channel. Every request needs relay access and an Ed25519
signature from the archive. The signature binds method, path, body, timestamp and nonce, and is valid for two minutes.
Nonces are stored in a transaction so replays are rejected.

## Encryption and recovery

Each channel archive has its own X25519 key; each block uses an ephemeral key, HKDF-SHA-256 and AES-256-GCM. The block
id, key id, ephemeral key, salt and nonce are authenticated as AAD. The encrypted manifest holds names, messages, block
references and the SHA-256 of each file. File blocks are up to 1 MiB.

A snapshot is published in the index only after its manifest is stored. If an upload fails before that, orphaned
encrypted blocks may remain in Telegram. A failed recovery deletes the new local channel and its partial copies. A
completed recovery creates a new private channel and checks the SHA-256 of every file.

The recovery package contains both the decryption key and the key that signs access to the remote archive: whoever has
it can read and manage that archive. Vía's collaboration roles govern the live channel; the owner hands out the
recovery package explicitly. Removing a participant from the channel does not revoke a package they already exported.
To change who can decrypt future snapshots, create a new archive with new keys.

Cloudflare and Telegram can observe sizes, timing, frequency and transport identifiers. A saved history is a snapshot.
This first version saves snapshots of up to 64 MiB and 200 files automatically. The index keeps the last 100 snapshots
per remote archive; older encrypted blocks are not deleted from Telegram. Unchanged files reuse their blocks. Telegram's
429 responses are honored with bounded retries. Reaching a limit reports an error.

## Bridge API

Every route needs the relay's bearer token and the client's signature headers.

- `POST /v1/telegram/:archive/configure` links a private Telegram channel.
- `POST /v1/telegram/:archive/records/:id` stores an encrypted envelope.
- `GET /v1/telegram/:archive/records/:id` fetches the envelope.
- `POST /v1/telegram/:archive/snapshots` publishes a complete manifest.
- `GET /v1/telegram/:archive/snapshots` lists the available snapshots.

The integration covers encrypted storage and recovery. Importing readable messages from Telegram, syncing changes made
by other clients back into the local channel, cleaning up orphaned blocks, and distributing keys automatically by role
are not done yet. Vía's bots use the local API described in [Bot API](../../docs/bot-api.md).

## Validation

`node --test test/channels-archive.test.js` covers permissions, revocation, tampered envelopes and a full snapshot and
recovery through the real Durable Object code, with Telegram simulated. A real check needs a configured bot and a
reachable private channel.

References: [Telegram Bot API](https://core.telegram.org/bots/api#sending-files) and
[Durable Objects](https://developers.cloudflare.com/durable-objects/).

## No chat bot

The bot only posts and fetches the archive's encrypted documents. Earlier versions also ran an ID helper behind a
Telegram webhook (`/telegram/webhook`) that answered `/id` and every private message; no app used it and it was
removed. The relay's scheduled legacy sweep empties what it stored (update ids and a reply counter per chat id). A
deployment that had registered that webhook should remove it with the Bot API's `deleteWebhook`;
`VIA_TELEGRAM_WEBHOOK_SECRET` is no longer read.

## Automatic saving

Linking a destination enables automatic saving, also for destinations linked in earlier versions. The app compares the
content with the last complete snapshot, groups changes for 1.5 seconds, encrypts on the client, and publishes a
manifest only after its blocks are stored. It does not ask for biometric approval on each change: authorizing the
destination covers later snapshots. Vía must stay open on that device.

Failures are shown in the channel and retried with backoff from 15 seconds up to five minutes. On restart, the app
compares local content with the last saved state and resumes what is pending. Closing the app cancels network
operations; a snapshot is never announced as complete before its manifest is published. Private keys stay in the local
vault and in the exported recovery package; the Worker and Telegram receive only ciphertext.
