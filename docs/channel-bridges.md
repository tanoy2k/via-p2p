# Channel bridges: Telegram and Slack

Vía keeps messages end to end encrypted between your devices and the people you add. Two everyday needs push outside
that perimeter, and bridges handle them **opt-in, per channel**:

1. **Approval alerts.** When a local agent (through MCP or the CLI) asks for permission for a sensitive operation, you
   may not be looking at Vía. A short notice in Telegram or Slack tells you there is an approval waiting, which you
   then confirm in Vía with your second factor.
2. **Gradual adoption.** A Vía channel can post outbound notices to an operations group in Telegram or a Slack channel
   without forcing the whole external team to move on day one.

The code is `core/channel-bridges.js`. There is no screen for bridges yet: they are configured through the core's
owner actions `bridge.configure`, `bridge.remove` and `bridge.list`, which only the owner's own session can call;
configuring or removing one needs a second factor confirmed within the last five minutes.

## Being honest about encryption

Vía never pretends that an external channel has Vía's guarantees.

- Every bridge is labelled `mode: "external_bridge"`, `leavesViaE2E: true`, and carries the warning *Puente externo
  activo · Sale del entorno cifrado E2E de Vía* ("External bridge active · leaves Vía's end-to-end encryption"). The
  screen does not show it as a badge yet.
- Every forwarded message carries the channel, the original author and the same warning.
- `publicBridge()` and `list()` never expose the bridge secret (the Telegram bot token or the Slack webhook/token) to
  the screen or in HTTP responses; they only report `secretConfigured: true`.
- Approval notices (`notifyAgentApproval()`) go to the approval bridges of the channel the request concerns; if that
  channel has none, they go to **every** bridge with approval notices on. They carry only the agent's name and a
  readable description of the requested action. **Never** approval tokens, keys, signatures or links that would approve the operation without going through
  Vía's local second factor.

## Providers

| Provider | `target` | `secret` | Outbound call |
| --- | --- | --- | --- |
| `telegram` | Numeric chat id (for example `-100123456789`) or `@channel` | Bot token from BotFather | `POST https://api.telegram.org/bot<secret>/sendMessage` with `disable_web_page_preview: true` |
| `slack` | Channel name or id (`#ops`, `C0123456789`) | Incoming webhook URL (`https://hooks.slack.com/services/…`) or bot token (`xoxb-…`) | `POST` to the webhook, or `POST https://slack.com/api/chat.postMessage` with `Authorization: Bearer <secret>` |

## Rate limit

Each bridge sends at most **30 notifications per minute** (`BRIDGE_RATE_LIMIT = 30`). Beyond that, extra notifications
are refused (`rateLimited: true`) without calling Telegram or Slack.

## Internal API

- `bridges.configure({ channelId, provider, label, target, secret, enabled, notifyMessages, notifyApprovals })`
- `bridges.list(channelId = null)`
- `bridges.remove({ id, channelId, provider })`
- `bridges.notifyChannelMessage(channel, message)`
- `bridges.notifyAgentApproval(approval, channelId = 'personal')`
