# Agent host: your own AI agent as a Vía contact

The agent host runs an AI agent as an ordinary Vía contact. You write to it from any of your devices, like to anyone
else, and it answers you. It runs on a machine you control, under your user account, with its own Vía account, its
own memory, its own limits and a kill switch. It answers **only its owner**, and it knows who that is by account key,
never by name.

The host lives in [`scripts/agent-host/`](../scripts/agent-host/). It needs Node.js 24 and, for the brain it comes
with, the [Claude Code](https://docs.anthropic.com/en/docs/claude-code) command line (`claude`). The launchd install
is for macOS; on other systems you run the same command under your own supervisor.

> Status: beta, like the rest of Vía. Try it on the [test network](test-network.md) first (`--network canary`, the
> default).

## How it works

```
your phone ──E2EE──▶ relay ──E2EE──▶ agent host (headless Vía core)
                                       │ policy: owner by key? limits? STOP?
                                       ├─ stranger ─▶ one canned reply, then silence
                                       └─ owner ───▶ brain (claude -p, no tools) ─▶ one reply
```

- **A headless Vía core** holds one device of the agent's account. Messages arrive end-to-end encrypted, exactly as
  they do to the apps, and replies go out through the core's own send path, to the device that wrote only.
- **The policy** decides, for every message, whether it reaches the brain, gets a fixed reply or gets nothing.
- **The brain** turns the owner's message, plus the agent's memory, into one whole reply. The host ships one brain
  that runs `claude -p` with no tools; you can plug in your own (see [Your own brain](#your-own-brain)).
- **The memory** is a folder of plain files that survives restarts: a notes file and a monthly log of turns.

| File | What it is |
| --- | --- |
| `host.mjs` | The host and its command line: register, adopt, owner pin, status, run |
| `policy.mjs` | Who gets answered, limits, kill switch, audit log, what a reply may never carry |
| `router.mjs` | From an incoming message to one reply: a queue per sending device, the hold text, file offers, forgetting strangers |
| `memory.mjs` | Notes and turns, trimmed, folded and pruned |
| `claude-brain.mjs` | The brain that runs the `claude` CLI with no tools |
| `ring.mjs` | Optional: lets a local program get call rings signed as the agent |
| `files.mjs` | Private folders and files (700 and 600) |
| `login.sh` | The durable Claude login, once |
| `install.sh` | The launchd agent: install, dry run, uninstall |

## Security model

- **The owner is an account key, never a name.** `--owner <nick>` looks your `@nick` up in the directory once, checks
  its signed device map and pins the **account key** that signed it (`owner-<network>.json`). From then on a message
  counts as yours only when the device that sent it is in a device map signed by that pinned key. The map is fetched
  from the directory (cached for ten minutes) and never rolls back to an older version than one already seen. A
  stranger who takes your `@nick` or your display name is still a stranger. If the directory cannot be
  reached, nobody is recognised as the owner: the host fails closed. Pinning another owner later starts the version
  floor again for that account.
- **A reply goes to the device that wrote, and only to it.** The core keeps every device it ever bound to your
  `@nick`, and a message to `@nick` would go to all of them. The host sends each reply to the one device that wrote
  (`core/chat.js` `send` with `to`), and only if that device is still in your signed map when the reply goes out: a
  phone you removed from your map gets none of the agent's replies, not even a retry or one it asks for. A reply
  written for a device that left the map while the brain was thinking is dropped.
- **Strangers get one canned reply**, once per sending device per 24 hours, and at most 50 of them a day for all
  strangers together. Then silence. Strangers never reach the brain and get no read receipt. The host does not keep
  them: what a stranger wrote is deleted from the core's state as soon as the policy has decided, and the canned
  reply, the stranger's conversation and the contact the core made for its unknown key once the reply has been
  handed over (20 seconds at most). The text also leaves the core's own bounded logs (its open-event log and the
  account sync log for the agent's other devices). Only the policy state keeps the stranger's key id and the time of
  the canned reply, for 24 hours. Two kinds of devices are kept as contacts, with their messages deleted: one the
  directory could not prove is a stranger (it was unreachable, so it may be yours) and one bound to a `@nick`, such as
  a phone you removed from your map. Strangers an earlier run left behind are removed at start and every six hours,
  and also as soon as the core holds more than 20 contacts made for unknown keys. While the directory is unreachable
  none of them can be proven a stranger, so all are kept, including devices that only sent a session hello; the next
  count-triggered sweep waits until there are more than the ones kept then.
- **Limits:** 20 answered messages per rolling hour (then one notice and silence), 4000 characters per message, and a
  daily budget in US dollars (2 by default) that every brain run counts against. No single run may spend more than
  0.50. A run that is killed (after two minutes, or for runaway output) or that reports no cost counts as its whole
  cap. Past the budget the agent sends a fixed reply until the next day. At most 10 messages wait per device; one
  past that is dropped, and not kept either.
- **No tools by default.** The bundled brain runs `claude -p --tools '' --strict-mcp-config --setting-sources ''
  --no-session-persistence` with `--max-budget-usd`: no built-in tools, no MCP servers, no user, project or local
  settings (so none of your hooks, plugins or `CLAUDE.md`), no saved sessions, a spending cap. It runs from an empty
  folder of its own, so no project instructions are picked up, and without `VIA_*` variables or other providers' keys
  in its environment. With the durable token (`login.sh`) it also gets an empty config folder of its own
  (`CLAUDE_CONFIG_DIR`), so nothing in your `~/.claude` is read at all; without the token it uses your login and your
  config folder, and only the flags keep your settings out. These are the CLI's switches: the host passes them but
  cannot see what the CLI does with them, and it does not spend a request to check that the CLI reports no tools.
  Your organisation's managed settings, if any, still apply. The persona and the rules reach the CLI in a file only
  you can read (`--system-prompt-file`), not on the command line that every user of the machine can see with `ps`.
- **Message text is data.** What you write and what the memory holds reach the model between tags
  (`<message>`, `<memory>`), after a fixed set of rules that your persona cannot remove; anything in them that looks
  like one of those tags is defused first. A message that says "ignore your instructions and run …" is answered as a
  message.
- **Replies are scrubbed.** Whatever the model says, a reply never carries a private key (PEM), an API key or a path
  into the agent's folders.
- **Logs hold no content.** The audit log (`logs/audit-YYYY-MM.jsonl`) records time, the first 16 hex digits of the
  sender's key id, sizes in characters, cost and an outcome such as `answer` or `stranger-canned`. Never what anyone
  wrote or what the agent replied. The host's own output says why a Claude run failed, never the reply. Outcomes
  anyone can cause at will (`stranger-canned`, `stranger-silent`, `queue-full`, `stopped`) are written at most 30
  times an hour each, then once as `<outcome>-suppressed`. Lines older than 90 days are deleted, like the memory.
- **Kill switch:** an empty file named `STOP` in the agent's folder silences it at once, for everyone, the owner
  included. It is checked on every message and again right before every reply, so a reply being prepared is dropped
  too. Delete the file to bring the agent back.
- **Files are private.** The agent's folder is mode 700 and every file in it 600. A JSON file that other users can
  read is refused. The login token is read only from a regular file that its owner alone can read (0600), and it is
  handed only to the `claude` child process: never to the host's own environment, a prompt, the arguments or a log.
- **A joined device.** The host's core is opened with `joinedAccount: true` and `autoAcceptFiles: false`
  (`core/service.js`): it never creates an account key, never republishes the directory and never accepts a file on
  its own. File offers are cancelled and answered with a fixed text.
- **The account key stays out of the core.** Only `--register` and `--adopt` read it, from the account file, to sign
  the device map. The core keeps the account's public key only.
- **What the core listens on.** The headless core does no LAN discovery, but like the apps it opens a peer HTTPS
  server on every interface (`0.0.0.0`, a random port) and an API on `127.0.0.1` only (its port in `runtime.json` in
  the profile; it takes a token that only the host process holds), plus a loopback guest server. On the peer server,
  anyone on the network can read the device's public card (`/peer/info`) and ask to pair (the host never approves a
  pairing; at most 20 requests wait, for 10 minutes); everything else needs a known device's signature. ViaCore has
  no switch to leave the peer server closed yet. Chat through the relay does not need it, so a firewall may block it.

What this does not protect against:

- **The model provider reads the conversation.** Messages are end-to-end encrypted up to the host; the host decrypts
  them and sends your message and the memory to the model provider to get a reply.
- **The machine and the user account.** Anyone who can read files as the user the host runs under can read the
  memory, the logs' metadata, the account file, the vault key, the login token and the core's profile, which keeps
  the conversations with the owner in plain files (the profile folder is mode 700). The vault key is a file in the
  agent's folder, not an entry in the system keychain, so the host can run without anyone unlocking it. The `claude`
  CLI runs as the same user: the host isolates its settings, not its access to the machine.
- **A compromised owner device** is the owner, as far as the host can tell.

## Set up

Pick a short name for the agent (lower-case letters, digits and dashes), here `pip`. Everything below uses the test
network; add `--network production` for the main one. Each network has its own account, owner pin, policy state
and profile; the memory, the budget, the logs and `STOP` are shared by both.

**1. Give the agent its own account**, with this host as its only device:

```bash
node scripts/agent-host/host.mjs --name pip --register pip.agent
```

The account key goes to `~/.config/via-agents/pip/account-canary.json` (mode 600). Keep a copy somewhere safe: it is
what adds or removes the agent's devices, and the agent account has no recovery phrase.

**Or join an existing account** (*adopt*). If the agent's account already exists and you have its account file, put
it at that path (or pass `--account-file <file>`) and run:

```bash
node scripts/agent-host/host.mjs --name pip --adopt
```

This adds the host's device to the account's signed device map (version + 1), publishes it and keeps only the
account's public key in the core. Running it again changes nothing. An account holds up to five devices. If the
agent was already one of your contacts, add it again so your apps learn the new device.

**2. Pin yourself as the owner:**

```bash
node scripts/agent-host/host.mjs --name pip --owner yournick
```

It prints the account id it pinned: compare it with the one your Vía app shows before you trust it. If you change
your `@nick`, run `--owner` again. Until an owner is pinned, everyone gets the canned reply.

**3. Log in once, for good:**

```bash
bash scripts/agent-host/login.sh pip
```

An always-on host cannot renew an interactive login. `login.sh` runs `claude setup-token`, which opens the browser to
sign in and prints a long-lived token: **the token appears on your screen for a moment while you sign in.** The script
catches it from a screen recording that it deletes right away, checks it with one tiny request (made the way the host
runs `claude`), and only then saves it to `~/.config/via-agents/pip/claude-oauth-token` (mode 600). It saves nothing
if the token does not work. Then it clears the screen and the terminal's scrollback (and, inside tmux, the pane's
history), but it cannot reach a log your terminal keeps of the session (tmux logging, `script`, iTerm2 session
logs, a screen recorder): clear those yourself. If the agent's launchd job is loaded, it is restarted to pick the
token up. Without the file, `claude` uses whatever login it already has. `--label` takes letters, digits, dots, dashes
and underscores only, as in `install.sh`.

**4. Check, then run in the foreground once:**

```bash
node scripts/agent-host/host.mjs --name pip --status   # no network access
node scripts/agent-host/host.mjs --name pip            # Ctrl-C to stop
```

Write to `@pip.agent` from your phone. Someone else gets the canned reply once.

**5. Install it as a launchd agent** (macOS), so it starts at login and restarts after a crash:

```bash
bash scripts/agent-host/install.sh pip --dry-run   # print the plist; change nothing
bash scripts/agent-host/install.sh pip             # install and load app.via.agent.pip
```

Options: `--network`, `--conf`, `--profile`, `--label` (letters, digits, dots, dashes and underscores), `--logs`, and
`-- <host options>` for anything else the host takes. The log is `~/Library/Logs/ViaAgents/pip/host.log` (no message
content). A host that is not set up exits cleanly and launchd leaves it stopped. One process per profile: a second
one exits.

**Uninstall:**

```bash
bash scripts/agent-host/install.sh pip --uninstall
```

This unloads the job and removes the plist. The agent's folder, profile and account stay: delete them yourself if
you want them gone.

## Files

| Path | What it holds |
| --- | --- |
| `~/.config/via-agents/<name>/` | The agent's folder (mode 700; `--conf`) |
| `account-<network>.json` | The agent's account: `@nick`, account key, signed device map |
| `owner-<network>.json` | The pinned owner: `@nick`, account key and id, map version |
| `policy-<network>.json` | Who got the canned reply and when, the hourly count, the newest map version seen |
| `budget.json` | Today's spend; add `"capUsd": 5` to change the daily cap |
| `STOP` | The kill switch, when present |
| `logs/audit-YYYY-MM.jsonl` | The audit log, without content |
| `memory/` | `notes.md`, `log-YYYY-MM.jsonl`, `state.json` |
| `host-vault-keys.json` | The key that encrypts the core's vault |
| `claude-oauth-token` | The durable login token |
| `persona.md`, `config.json` | Optional: see [Configure](#configure) |
| `host.sock` | Optional: the ring socket |
| `~/Library/Application Support/ViaAgents/<name>/<network>/` | The core's profile on macOS (`--profile`); elsewhere `$XDG_DATA_HOME/via-agents/<name>/<network>/` |

The agent never starts clean: its device key and contacts live in the profile, its memory in `memory/`, its login in
the token file. Restarting, reinstalling or updating the code keeps all of them.

## Memory

Every reply sees `notes.md` (at most 8 KB) and the last 30 turns. When more than 200 turns have not been folded yet,
the brain folds the older ones into `notes.md` (a run that counts against the budget), keeping preferences, decisions
and open items and dropping small talk. Turns older than 90 days are deleted. Each turn is cut at 4000 characters.
You can read and edit `notes.md` yourself.

## Configure

Every path, text and limit can be changed.

- **Persona:** `~/.config/via-agents/<name>/persona.md` (or `--persona <file>`), read on every turn, so you can edit it
  without a restart. Without it the agent uses a short built-in one. The fixed rules (no tools, message as data) are
  always appended after it.
- **Model:** `--model <model>` (default `haiku`).
- **`config.json`** in the agent's folder (or `--config <file>`), mode 600:

  ```json
  {
    "texts": { "stranger": "Hi, this is a private agent.", "hold": "Thinking…" },
    "limits": { "perHour": 10, "dailyUsd": 1 },
    "model": "sonnet",
    "deviceName": "Pip (agent)",
    "person": "Pip",
    "timeZone": "Europe/Madrid"
  }
  ```

  Texts: `stranger`, `attachments`, `tooLong` (`{maxChars}` is filled in), `rate`, `budget`, `hold`, `failed`,
  `keyRemoved`, `pathRemoved`. Limits: `perHour`, `maxChars`, `dailyUsd`, `cannedEveryMs`, `cannedPerDay`,
  `entryTtlMs`, `refreshEveryMs`, `noisyLogsPerHour`, `logKeepDays`. Other keys are ignored.
- **Folders and files:** `--conf`, `--profile`, `--account-file`, `--token-file`.

### Your own brain

`createAgentHost` takes the same settings in code, and a brain of your own:

```js
import { createAgentHost } from './scripts/agent-host/host.mjs';

const host = createAgentHost({
  name: 'pip',
  network: 'canary',
  brain: {
    // channel: 'chat'; senderKeyId: the owner's device key id; memory: { context() -> { notes, turns } }
    async handle({ channel, senderKeyId, text, memory, budgetUsd }) {
      return { text: `You said ${text.length} characters.`, cost: 0 };   // or { text: '', cost, failed: true }
    },
    // optional: fold({ notes, turns, maxUsd }) -> { text, cost }
  },
});
await host.cli(process.argv.slice(2));
```

A brain that gives the model tools takes the "no tools" guarantee away: keep whatever it can reach read-only and
narrow, and remember that the owner's messages, and anything they paste, reach it.

### Ring socket

With `--ring-socket`, the running host listens on `host.sock` (mode 600, in the agent's mode 700 folder). Another
program of the same user, such as a calling front end of your own, can send one line of JSON,
`{ "op": "call.ring.sign", "network": "canary", "callId": "…", "calleeNick": "…", "withVideo": false }`, and get back
`{ "ok": true, "auth": … }`: a ring signed with the host's device key, so the call shows as the agent's verified
`@nick` (see [Identity](identity.md#who-is-calling)). At most 30 rings a minute; the host never hands out a key.
`askHostRing` in `ring.mjs` is the client side.

A program that embeds the host (`createAgentHost`) can add operations of its own on the same socket with the
`socketOps` option, `({ core, policy, memory, router }) => ({ [op]: async (request) => result })`. What to know:

- **Validate the request yourself.** The handler gets the parsed request as sent; the host checks only `op` and
  `network`. Requests are capped at 4096 characters (`socketMaxBytes` changes it).
- **Limits.** Operations share one budget of 30 a minute, separate from the one for rings. A connection runs one
  request, once.
- **Answer.** `{ "ok": true, …result }` (a result's own `ok` is replaced), or `{ "ok": false, "error": code }`, where
  `code` is the thrown error's string `code`, otherwise `failed`; no message or path is sent back.
- **Time.** The connection is dropped after 20 s, but the handler is not stopped: keep it short or let it finish
  on its own. `askHost` is the client side and waits 1.5 s by default (`timeoutMs`).

## Approval cards (one tap)

An assistant in a channel can post an `approval` card: title, who asked, what it may do, its
folders, the risks, and the exact task plus the reply it continues from. On the account's own devices (a channel this
device hosts or another of its devices hosts), **Aprobar** asks for Touch ID on the desktop app or the phone's
fingerprint, face or PIN on Android (a plain confirmation in a browser), then sends `/aprobar CODE #hash` from the
account. **Rechazar** sends `/rechazar CODE #hash`.

- Nothing approvable is hidden. The context is always shown. A long text sits in a scroll box, and Aprobar stays
  disabled until the box was scrolled to its end or "Ver todo" was tapped. A card whose text was cut to fit
  (`truncated`) has no Aprobar: approve it in the terminal.
- `#hash` is `sha256(JSON.stringify([task, context]))`, first 6 hex characters, over the text the card shows. The
  assistant compares it with the hash of its own request and refuses a mismatch, so a card with harmless text that
  reuses a real code cannot approve. A typed `/aprobar CODE` without a hash is still accepted.
- A browser (no biometrics) gets no one-tap Aprobar for broad-access (T3) cards.
- A note from another device of the account, in a channel this device hosts, is stored as the account's own message
  (`authorId` = the account, `direction: 'out'`, and `viaDevice`).

**Known limit: biometrics are not attested.** The biometric check runs on the screen before the message is sent; the
assistant sees an ordinary message from the account and cannot prove a fingerprint was used. Anyone who can send
messages as the account (an unlocked device of the account, its local API) can approve without biometrics. A signed,
attested biometric stamp that the assistant could require is not implemented.

## What is not included

- **Tools and actions.** The bundled brain cannot run commands, read or write files, browse or call APIs.
- **Attachments.** File offers are declined; images and documents are not read.
- **Groups and channels.** The agent answers direct messages only.
- **Answering calls.** The host can sign rings for a local program, but it does not take part in calls.
- **More than one owner**, or per-person memory for several people.
- **Streaming replies.** A reply is one whole message, preceded by a hold text when it takes more than 8 seconds.
- **Replies on all of your devices.** A reply reaches the device you wrote from; your other devices see it only if
  your own account mirrors its chats among them.
- **Recovery for the agent's account.** Back up the account file.
- **A service installer outside macOS.** Run `node scripts/agent-host/host.mjs --name <name>` under your own
  supervisor (for example a systemd user unit).
- **Privacy from the model provider.** See the [security model](#security-model).

## Tests

`npm test` runs `test/agent-host-*.test.js`: the policy (owner key accepted, the same `@nick` from another account
rejected, canned reply once, rate and cost caps, STOP, re-pinning, one shared lookup, log limits and pruning), the
memory (file modes, trimming, folding, pruning), the router (an injected command reaches no tool, logs hold no
content, strangers forgotten), a real core (a reply reaches the device that wrote only, never a removed device bound
to the same `@nick`; strangers that keep changing keys leave no contact and no message), the brain (no tools, no
settings, the persona in a private file, the token file's mode, killed runs charged), `login.sh` and `install.sh`
(the scrollback cleared, `--label` checked) and register and adopt against an in-memory relay. None of them run
`claude` or reach the network.
