# Vía documentation

Vía is an end-to-end encrypted, peer-to-peer messenger for people, their devices and their AI agents. This folder
holds the user guides, the architecture notes and the specifications that the code follows.

Vía is in public beta (0.15): until 1.0.0, protocols, storage formats and APIs can still change. Where a
document describes something that is designed but not built yet, it says so. For the security model and its known
gaps, [SECURITY.md](../SECURITY.md) is the reference.

## Start here

| Document | What it covers |
| --- | --- |
| [Getting started](getting-started.md) | Create your account, add contacts, link your devices, chat, send files, groups, calls. |
| [Vía on Windows](windows.md) | Install on Windows, allow Vía on your network, link a second device and send a first file. |
| [Platforms](platforms.md) | What the desktop, Android and web apps do differently. |

## How it works

| Document | What it covers |
| --- | --- |
| [Architecture](architecture.md) | Repository map, components, routes between devices, file transfer. |
| [Connectivity](connectivity.md) | LAN, relay and mailbox (and WebRTC for calls): which path a message or file takes, and when. |
| [Cryptography](cryptography.md) | Which primitives protect what today, layer by layer, and what is still missing. |
| [Identity](identity.md) | Account key, signed device map, `@nick` directory, recovery with phrase + authenticator. |
| [Sync](sync.md) | How the devices of an account mirror chats, contacts, groups and channels. |
| [Groups](groups.md) | People-based groups: signed state chain, group keys, relay slots, message rules. |
| [Mailbox](mailbox.md) | Sealed envelopes the relay keeps for devices that are offline. |
| [Protocol](protocol.md) | What travels on the wire: LAN discovery and requests, relay frames, sealed sessions, file transfer, limits. |

## Agents and integrations

| Document | What it covers |
| --- | --- |
| [MCP and CLI](mcp.md) | Connect an AI agent to Vía: setup, tool catalog, permissions, human approval, threat model. |
| [Agent host](agent-host.md) | Run your own AI agent as a Vía contact that answers only you, with its own memory, limits and kill switch. |
| [Bot API](bot-api.md) | Local HTTP API for channel bots (read and post). |
| [Channel bridges](channel-bridges.md) | Opt-in outbound notifications to Telegram or Slack. |
| [Telegram encrypted archive](../infra/relay/TELEGRAM.md) | Encrypted channel backups stored in a private Telegram channel. |
| [Theme protocol](theme-protocol.md) | `via-theme/1`: declarative, validated themes for people and agents. |

## Contributors and maintainers

| Document | What it covers |
| --- | --- |
| [Test network](test-network.md) | The separate test network, its rules, and the automated evals that run against it. |
| [Releasing](maintainers/releasing.md) | Release pipeline, code signing and notarization. |
| [Contributing](../CONTRIBUTING.md) | How to propose a change. |
| [Changelog](../CHANGELOG.md) | What changed in each release. |

## Suggested reading paths

- **Using Vía:** [Getting started](getting-started.md), then [Platforms](platforms.md).
- **Contributing code:** [Architecture](architecture.md), [Connectivity](connectivity.md), then the spec of the area
  you touch ([Identity](identity.md), [Sync](sync.md), [Groups](groups.md), [Mailbox](mailbox.md)).
- **Reviewing security:** [SECURITY.md](../SECURITY.md), [Cryptography](cryptography.md), [Identity](identity.md),
  [Groups](groups.md), [Mailbox](mailbox.md).
- **Connecting an agent:** [MCP and CLI](mcp.md).

## A note on the interface language

The apps' interface is currently mostly in Spanish. The guides name each screen or button in English and give the
on-screen Spanish label in parentheses the first time, for example **Settings** (*Ajustes*).
