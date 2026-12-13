# Bot API

A bot is a credential bound to **one channel** that lets a script read the channel and, if allowed, post to it, over a
small local HTTP API. For AI agents with wider needs (several channels, files, decisions, secrets), use
[MCP and CLI](mcp.md) instead.

## Connect a bot

The apps have no screen for this yet. A bot is created with the core's owner action `bot.create`
(`{ channelId, name, role: "reader" | "editor", hours }`, 8 hours by default), which only the owner's own session can
call, for a channel hosted on that device, and which needs a second factor confirmed within the last five minutes.
The credential is returned **once**. A bot is listed with the integrations under **Agents & MCP**
(*Agentes y MCP*), where you can revoke it.

- A **reader** reads messages and file metadata. An **editor** can also post messages.
- Bots have a visible identity in the feed.
- The core checks scope, expiry and revocation on every request. A bot's limits also apply if someone tries to use
  its credential through MCP.

## Local API

The generated configuration includes `baseUrl`, `channelId`, `id` and `token`. The app must be running. Its local port
changes on every start; the local file `runtime.json` in Vía's data folder tells you the current one (its `port`
field), as it does for MCP. The API lives under `/api/bot/v1` on `http://127.0.0.1:<port>`.

Send the credential as `Authorization: Bearer TOKEN`.

| Method | Path (relative to `baseUrl`) | Result |
| --- | --- | --- |
| GET | `/me` | The bot's name, channel and role |
| GET | `/channels/ID/messages?after=TIMESTAMP` | Up to 200 messages after the cursor |
| POST | `/channels/ID/messages` | Posts JSON `{ "text": "…" }`, up to 4000 characters |
| GET | `/channels/ID/files?after=TIMESTAMP` | Up to 200 file metadata entries after the cursor |

- `after` is a Unix timestamp in milliseconds. To fetch the next page, pass the timestamp of the last result together
  with `afterId=ID` of that result. Order is chronological and stable by timestamp and id.
- Limit: 120 requests per minute per credential.
- The API is local and applies the same Host and Origin checks as the rest of the core. Automation running on another
  machine should go through an authorized Vía client instead of exposing this API.

This first version covers reading and posting text and links. Files are shared through Vía's own features and
[MCP](mcp.md), with explicit permissions. Encrypted channel backups to Telegram are described in
[Telegram archive](../infra/relay/TELEGRAM.md).

## Example

```bash
PORT=$(node -e "console.log(require(process.argv[1]).port)" "/path/to/via/data/runtime.json")
curl -s -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:$PORT/api/bot/v1/me"
curl -s -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"text":"Build finished"}' \
  "http://127.0.0.1:$PORT/api/bot/v1/channels/$CHANNEL/messages"
```
