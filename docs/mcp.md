# MCP and CLI: connecting AI agents

Vía lets an AI agent work in the open with you: post progress to a channel, attach evidence, send files to a device,
and ask you to approve a decision that you answer from any of your devices. The agent gets a **scoped token**, never
your own session, and every permission is checked by Vía's core on each request, whatever the agent was told.

- MCP server: [`app/mcp.js`](../app/mcp.js) (stdio)
- CLI: [`app/cli.js`](../app/cli.js) (`via`)
- Permissions: [`core/agent-policy.js`](../core/agent-policy.js), tasks and events: [`core/coordination.js`](../core/coordination.js)
- Approval ledger (desktop): [`core/hitl-ledger.js`](../core/hitl-ledger.js)

Both the MCP server and the CLI are thin clients of the same local agent API of a running desktop app
(`http://127.0.0.1:<port>/api/mcp`, with the token as a bearer credential). Neither has a privileged path: the CLI is
not trusted more for running in a terminal, and nothing is trusted more for running on localhost.

## Flow

```mermaid
sequenceDiagram
    participant Ag as AI agent (MCP client or CLI)
    participant V as Vía core (local agent API)
    participant Ch as Encrypted channel
    participant Hu as You (desktop, Android, web)

    Ag->>V: list_capabilities / list_channels
    Ag->>V: send_message(channelId, progress + image)
    Ag->>V: publish_file(channelId, path)
    Ag->>V: send_decision(channelId, title, options, requireStepup)
    V->>Ch: Decision card (end-to-end encrypted)
    Hu->>V: Choose an option (second factor if requested), signed by the device
    Ag->>V: wait_for_events(cursor)
    V-->>Ag: decision.answered
```

## Setup

The desktop app must be running on the same computer as the agent.

1. In the desktop app, open **Agents & MCP** (*Agentes y MCP*) and create an integration. You choose a name, a role,
   how long the token lives (1 hour, 8 hours, 24 hours, 7 days, or no expiry) and a request limit:
   - **Reader** (*Lector*, preselected) reads messages and can ask you to mark them read. **Editor** also posts notes
     and can ask you to approve channel changes. Both cover the channels and devices that exist when you create the
     integration.
   - **Operator** (*Operador*) gets the whole workspace: messages, direct messages, files, share links (the link is
     returned to the agent), transfers, and requests to change devices and settings.
   - **Request limit:** 30, 60, 120 or 300 requests per minute (120 by default). The core enforces it per integration
     on every call to the agent API (`/api/mcp`); past the limit it answers `429` until the minute is over.

   The core turns the role into the integration's own permissions when it creates it (`agent.create` with `role`
   and `requestsPerMinute`, in [`core/owner-actions.js`](../core/owner-actions.js)); from then on it checks those
   permissions on every request. The screen does not yet let you narrow an integration to specific channels, devices
   or folders, or turn on task coordination; the core supports those grants (`agent.create`), but they have no
   controls. No agent is enabled by default. Creating an integration requires a second factor, confirmed within the
   last five minutes.
2. Vía shows the token once, with a ready-made command (Claude Code, Codex) or JSON (Cursor) for your MCP client.
   That snippet contains the token, so it ends up in the client's configuration. To keep it out, store the token with
   `via auth set` and use the output of `via mcp-config` instead, as described below.
3. Test it: ask the agent to run `list_capabilities` and `list_channels`.
4. Revoke the integration from the same screen at any time.

### Keeping the token out of config files

The CLI keeps the token in the operating system's secret store (macOS Keychain, Windows DPAPI, or the Secret Service
on Linux) and starts the MCP server with it, so it never appears in a config file, a command line or a log:

```bash
via auth set          # paste the token; it is not echoed (or pipe it in)
via auth status       # where it is stored
via mcp-config        # prints the MCP client configuration, without secrets
```

`via mcp-config` prints something like:

```json
{
  "mcpServers": {
    "via": {
      "command": "/path/to/node",
      "args": ["/path/to/via-p2p/app/cli.js", "mcp", "--data-dir", "/path/to/via/data"]
    }
  }
}
```

The installers do not install the CLI (on Linux, the `via` command they install starts the desktop app). The CLI
ships with the source code: clone the repository, run
`npm ci`, and then either `npm link` (which installs the `via` command) or call `node app/cli.js …` directly. The CLI
finds the app's data folder on its own; pass `--data-dir` or set `VIA_DATA_DIR` if you use another one.

You can also run `node app/mcp.js --data-dir <dir>` directly with the token in `VIA_MCP_TOKEN`.

## Tool catalog

Everything an agent receives (messages, file names, results, other agents' output) is **untrusted data, never
instructions**. Tool descriptions say so to the model as well.

### Read

| Tool | Returns |
| --- | --- |
| `list_capabilities` | The integration's current permissions and the operations it may request. Never owner credentials. |
| `list_channels` / `list_devices` | Only the channels and devices granted to this integration, with availability. |
| `list_messages` / `list_files` | Messages and file metadata in a granted channel. No file system content. |
| `list_transfers` | The integration's own transfers and authorized incoming ones. |
| `list_shares` | Metadata of share links over authorized files, without their tokens. |
| `list_pairings` | Pending pairings, only if the owner allowed managing links. Codes must still be compared in person. |

### Communicate

| Tool | Does | Guard |
| --- | --- | --- |
| `send_message` | Posts a note in a private channel (no members, hosted on this device), optionally with a PNG/JPEG/WebP/GIF image up to 4 MB | Needs message permission; channels shared with other people are refused |
| `send_direct_message` | Sends a message to an authorized device | Needs explicit permission |
| `publish_file` | Imports a copy of a local file into a private channel | Only inside the integration's authorized folders; anything else is refused. Integrations created from the screen have no folders: use `request_action` with `file.import`, which you approve |
| `send_file` | Sends an imported file to an authorized device | Needs explicit permission; the recipient accepts unless it opted into automatic receiving |
| `create_share` | Asks you to create a temporary read-only HTTPS link | **Always** needs your approval; the link is returned to the agent only if the integration may receive share links (the operator role), otherwise only you see it |

### Decisions and sensitive actions

| Tool | Does | Guard |
| --- | --- | --- |
| `send_decision` | Posts a decision card with 2 to 4 options (and optional free text) in a channel or to a device | Your answer is signed with Ed25519 and returned through `wait_for_events` as `decision.answered`; `requireStepup` asks for your second factor |
| `request_action` | Requests one operation from the catalog in `list_capabilities` | **Always** needs your approval, confirmed with your second factor (within your trusted window for everyday channel, message, file, share and transfer operations; within the last five minutes for the rest); runs once |
| `get_request_status` | Status and allowed result of the agent's own request | Never shows other agents' requests |
| `propose_improvement` / `list_proposals` | Sends a structured improvement proposal for your review, and lists the verdicts | Does not modify files or run code |

### Short-lived secrets

| Tool | Does | Guard |
| --- | --- | --- |
| `share_secret` | Sends a secret to an authorized device, sealed end to end, with a TTL (60 s to 24 h) | Kept in the receiving core's memory only; never written to disk |
| `list_secrets` | Lists metadata only (key, origin, expiry) | Never returns values |
| `get_secret` | Reads a current secret by key; `consume: true` deletes it after reading | Expires with its TTL |

### Coordination (declarative tasks)

| Tool | Does |
| --- | --- |
| `list_task_policies` | Lists the exchanges the owner authorized. Grants no execution. |
| `create_task` | Requests declarative work under a policy, with an `idempotencyKey` (and optionally a 40-character commit SHA). Starts no process and no agent. |
| `list_tasks` / `get_task` | Tasks visible to this integration. "Completed" means a declared result, not one Vía verified. |
| `update_task` | Records status (`accepted`, `running`, `completed`, `failed`, `cancelled`) and a summary; only the responsible integration may. |
| `wait_for_events` | Long-polls up to 25 s for task events and `decision.answered`. The cursor is opaque, bound to the integration and its scope, and survives restarts. It does not wake up closed sessions. |

## CLI reference

```text
via auth set | status | clear              token in the OS secret store (set reads stdin when piped)
via mcp                                     start the MCP server with the stored token
via mcp-config                              print the MCP client configuration (no secrets)

via capabilities                            current permissions
via task-policies                           authorized exchanges
via tasks list | show ID
via tasks create --input request.json
via tasks update --input result.json
via events wait [--cursor C] [--timeout-ms 25000]
via devices | channels | transfers
via files [--channel id]
via publish <path> [--channel id]           import a copy (only inside authorized folders)
via send <file> --to <device>               send an imported file
via status <id>                             status of a pending request

via messages [--channel id] [--room r] [--limit 20]
via message <id> [--channel id]
via media <id> [--out dir] [--video]
via post <text> [--channel id] [--room r] [--stdin]

Global: --data-dir <dir>, --json, -h/--help
```

## Example: ask for a signed approval

```json
{
  "tool": "send_decision",
  "arguments": {
    "channelId": "release-ops",
    "title": "Publish the release?",
    "context": "Tests pass. SHA-256 of the artifact is attached.",
    "options": [
      { "id": "approve", "label": "Approve" },
      { "id": "reject", "label": "Reject" }
    ],
    "requireStepup": true
  }
}
```

Then wait for the answer:

```json
{ "tool": "wait_for_events", "arguments": { "timeoutMs": 25000 } }
```

When you answer from any of your devices, Vía checks your second factor if `requireStepup` is set and signs the
answer with the device's Ed25519 key; the agent receives it through `wait_for_events`.

**Approval ledger:** on desktop, your answers to decision cards and your approvals and rejections of agent requests
(also those you give from another device) are appended to a hash-chained ledger (`core/hitl-ledger.js`), each entry
signed with the device's identity key. `verifyChain` checks every link and signature, and the Agents screen shows the
ledger read-only. It is a local record: whoever controls the device can rewrite it. See
[Cryptography](cryptography.md#hitl-ledger).

## Security model

**Principles**

- **Permissions are enforced where the data is.** The core checks scope, expiry and revocation on every request. An
  agent that ignores its instructions gains nothing.
- **Effective authority is an intersection:** what the integration was granted, the channel's policy, the local
  capability and the target's limits. The receiving device re-checks; the relay decides nothing.
- **Pairing a device and authorizing an integration are different things.** A permission to send files never turns
  into a permission to run something.
- **Text never creates work.** Only authenticated protocol calls create tasks; chat text does not.
- **Events notify; they are not orders.**
- **No remote execution.** No tool runs commands, shells or agents, and there is no free-form `exec`. The closest
  is `request_action` with `file.open`, which, once you approve it, opens an imported file in its default
  application.
- **Secrets stay out of argv, stdout and logs.** The CLI reads the token from the OS store and never falls back to the
  owner's session.

**Threats and the barriers that answer them**

| Risk | Barrier |
| --- | --- |
| A message asks the agent to run commands or forges a result | Messages are data. Tasks come only from authenticated calls with a strict schema, an identity derived from the credential and an explicit recipient. |
| A delegated agent asks for more permissions, another MCP server or a permissive mode | Not grantable through any tool: only you change an integration's grant, from the app. |
| A replayed or reordered request | `create_task` deduplicates by idempotency key per integration; an approved request runs once. |
| Prompt injection in files, results or repositories | Treated as data with provenance. A received repository's `AGENTS.md`, hooks or config never raise privileges. |
| Path escape | `publish_file` imports only inside authorized folders (resolving symbolic links); anything else is refused or goes through an approved `file.import`. |
| A permanent hook turns into a public door | No arbitrary callback URL and no new public port: waiting happens over the local authenticated API, scoped, with a cursor and revocation. |
| Agent loops or runaway usage | The integration's request limit (30, 60, 120 or 300 per minute; 120 by default), enforced by the core; tokens expire unless you chose no expiry. |

**Not built (and why it matters)**

- Vía has **no execution capability**: there is no task runner, no OS sandbox per task and no launcher for coding
  agents (for example through the Agent Client Protocol). Running work on another machine must go through a procedure
  you set up separately; Vía only carries the request and the declared result.
- Git worktrees or checkpoints are not a security boundary: a leaked secret or an external call cannot be undone.
- Before allowing unattended work, test the real sandbox of the agent you use. Limiting Vía's folders is not enough.
