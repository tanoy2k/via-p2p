#!/usr/bin/env bash
# Installs a Vía agent host as a launchd agent of this user (macOS) and loads it (docs/agent-host.md, "Install").
#
#   bash scripts/agent-host/install.sh <name> [options]              install ~/Library/LaunchAgents/<label>.plist, load it
#   bash scripts/agent-host/install.sh <name> [options] --dry-run    print the plist it would install; change nothing
#   bash scripts/agent-host/install.sh <name> [options] --uninstall  unload it and remove the plist
#
# Options:
#   --network canary|production   [canary]
#   --conf <dir> --profile <dir>  passed to the host (defaults: the host's own)
#   --label <label>               [app.via.agent.<name>]; letters, digits, dots, dashes and underscores
#   --logs <dir>                  [~/Library/Logs/ViaAgents/<name>]; host.log holds no message content
#   --host <script>               another entry point built on the host (it gets --network and the extra options)
#   -- <options>                  extra options for the host, such as --ring-socket or --persona <file>
#
# Kill switch without unloading: touch <conf>/STOP. The texts can be replaced through AGENT_HOST_PREFIX and
# AGENT_HOST_MSG_{UNINSTALLED,NO_NODE,NO_CLAUDE,UNKNOWN,INSTALLED,HINT,LABEL} (printf formats).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
REPO="$(cd "$HERE/../.." && pwd -P)"
NAME="${1:-}"
[[ "$NAME" =~ ^[a-z0-9][a-z0-9-]{0,39}$ ]] || { echo "usage: bash scripts/agent-host/install.sh <name> [--network canary|production] [--conf <dir>] [--profile <dir>] [--label <label>] [--logs <dir>] [--host <script>] [--dry-run|--uninstall] [-- <host options>]"; exit 1; }
shift
: "${AGENT_HOST_PREFIX:=[$NAME]}"
: "${AGENT_HOST_MSG_UNINSTALLED:=uninstalled (%s)}"
: "${AGENT_HOST_MSG_NO_NODE:=cannot find node (set NODE_BIN=…)}"
: "${AGENT_HOST_MSG_NO_CLAUDE:=cannot find claude in the PATH}"
: "${AGENT_HOST_MSG_UNKNOWN:=unknown option: %s}"
: "${AGENT_HOST_MSG_INSTALLED:=installed and loaded: %s}"
: "${AGENT_HOST_MSG_HINT:=status: launchctl print %s | head -20 · log: tail -f %s}"
: "${AGENT_HOST_MSG_LABEL:=--label takes letters, digits, dots, dashes and underscores only: %s}"
say() { local fmt="$1"; shift; printf "%s ${fmt}\n" "$AGENT_HOST_PREFIX" "$@"; }

NETWORK=canary; CONF=""; PROFILE=""; LABEL=""; LOGS=""; HOST=""; ACTION=install; EXTRA=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --network) NETWORK="${2:?}"; shift 2 ;;
    --conf) CONF="${2:?}"; shift 2 ;;
    --profile) PROFILE="${2:?}"; shift 2 ;;
    --label) LABEL="${2:?}"; shift 2 ;;
    --logs) LOGS="${2:?}"; shift 2 ;;
    --host) HOST="${2:?}"; shift 2 ;;
    --dry-run) ACTION=dry-run; shift ;;
    --uninstall) ACTION=uninstall; shift ;;
    --) shift; EXTRA=("$@"); break ;;
    *) say "$AGENT_HOST_MSG_UNKNOWN" "$1"; exit 1 ;;
  esac
done
[[ "$NETWORK" == canary || "$NETWORK" == production ]] || { say "$AGENT_HOST_MSG_UNKNOWN" "--network $NETWORK"; exit 1; }
LABEL="${LABEL:-app.via.agent.$NAME}"
# The label names the plist in ~/Library/LaunchAgents (and --uninstall removes that file): no slashes, nothing else.
[[ "$LABEL" =~ ^[A-Za-z0-9._-]+$ ]] || { say "$AGENT_HOST_MSG_LABEL" "$LABEL"; exit 1; }
LOGS="${LOGS:-$HOME/Library/Logs/ViaAgents/$NAME}"
DEST="$HOME/Library/LaunchAgents/$LABEL.plist"
DOMAIN="gui/$(id -u)"

# What the host runs with: the public host takes the agent's name and folders; another entry point only the network.
if [[ -z "$HOST" ]]; then
  HOST="$HERE/host.mjs"
  ARGS=(--name "$NAME" --network "$NETWORK")
  [[ -n "$CONF" ]] && ARGS+=(--conf "$CONF")
  [[ -n "$PROFILE" ]] && ARGS+=(--profile "$PROFILE")
else
  ARGS=(--network "$NETWORK")
fi
ARGS+=(${EXTRA[@]+"${EXTRA[@]}"})

if [[ "$ACTION" == uninstall ]]; then
  launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
  rm -f "$DEST"
  say "$AGENT_HOST_MSG_UNINSTALLED" "$DEST"
  exit 0
fi

# The real node binary (version managers hand out per-shell links that disappear) and the folder claude is in.
NODE="${NODE_BIN:-$(node -e 'process.stdout.write(require("fs").realpathSync(process.execPath))')}"
CLAUDE="$(command -v claude || true)"
[[ -x "$NODE" ]] || { say "$AGENT_HOST_MSG_NO_NODE"; exit 1; }
[[ -n "$CLAUDE" ]] || { say "$AGENT_HOST_MSG_NO_CLAUDE"; exit 1; }
PATH_VALUE="$(dirname "$NODE"):$(dirname "$CLAUDE"):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

render() {
  "$NODE" -e '
    const fs = require("fs");
    const [tpl, args, ...pairs] = process.argv.slice(1);
    const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    let out = fs.readFileSync(tpl, "utf8");
    for (let i = 0; i < pairs.length; i += 2) out = out.split(pairs[i]).join(xml(pairs[i + 1]));
    out = out.split("__ARGS__").join(JSON.parse(args).map((a) => `    <string>${xml(a)}</string>`).join("\n"));
    if (/__[A-Z]+__/.test(out)) { console.error("a placeholder was left in the template"); process.exit(1); }
    process.stdout.write(out);
  ' "$HERE/app.via.agent.plist.template" "$("$NODE" -e 'process.stdout.write(JSON.stringify(process.argv.slice(1)))' -- "${ARGS[@]}")" \
    __LABEL__ "$LABEL" __NODE__ "$NODE" __HOST__ "$HOST" __REPO__ "$REPO" __PATH__ "$PATH_VALUE" __HOME__ "$HOME" __LOGS__ "$LOGS"
}

if [[ "$ACTION" == dry-run ]]; then render; exit 0; fi

# What is set up (no network): the host exits cleanly at start when it has not joined an account yet.
"$NODE" "$HOST" "${ARGS[@]}" --status || true

mkdir -p "$HOME/Library/LaunchAgents"
mkdir -p -m 700 "$LOGS"
render > "$DEST.tmp"
plutil -lint "$DEST.tmp" >/dev/null
chmod 644 "$DEST.tmp"
mv "$DEST.tmp" "$DEST"
launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
launchctl bootstrap "$DOMAIN" "$DEST"
launchctl enable "$DOMAIN/$LABEL"
say "$AGENT_HOST_MSG_INSTALLED" "$DEST"
say "$AGENT_HOST_MSG_HINT" "$DOMAIN/$LABEL" "$LOGS/host.log"
