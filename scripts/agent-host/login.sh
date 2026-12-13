#!/bin/bash
# Gives an always-on Vía agent host its own long-lived Claude login, once (docs/agent-host.md, "Durable login").
#
#   bash scripts/agent-host/login.sh <name> [--conf <dir>] [--label <launchd label>] [--model <model>]
#
# Run it in a terminal. `claude setup-token` opens the browser to sign in and prints the token, so the token is on the
# screen for a moment while you sign in. It is caught from a screen recording (deleted right away), checked with one
# tiny request, and only then saved to <conf>/claude-oauth-token (mode 600; <conf> defaults to
# ~/.config/via-agents/<name>). The screen and the terminal's scrollback are cleared (and tmux's history, inside
# tmux), but a terminal that logs its sessions keeps a copy: clear that log yourself. Then the agent's launchd job
# (app.via.agent.<name> by default), if it is loaded, is restarted so it picks the token up.
#
# The texts can be replaced through AGENT_HOST_PREFIX and AGENT_HOST_MSG_{BROWSER,SCROLLBACK,SAVED,RESTARTED,FAILED,LABEL}.
set -euo pipefail
NAME="${1:-}"
[[ "$NAME" =~ ^[a-z0-9][a-z0-9-]{0,39}$ ]] || { echo "usage: bash scripts/agent-host/login.sh <name> [--conf <dir>] [--label <label>] [--model <model>]"; exit 1; }
shift
DIR="$HOME/.config/via-agents/$NAME"; LABEL="app.via.agent.$NAME"; MODEL="haiku"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --conf) DIR="${2:?}"; shift 2 ;;
    --label) LABEL="${2:?}"; shift 2 ;;
    --model) MODEL="${2:?}"; shift 2 ;;
    *) echo "unknown option: $1"; exit 1 ;;
  esac
done
: "${AGENT_HOST_PREFIX:=[$NAME]}"
: "${AGENT_HOST_MSG_BROWSER:=Your browser will open so you can sign in to your Claude account. Come back here when it is done. The login token appears on this screen for a moment while you sign in; it is cleared afterwards.}"
: "${AGENT_HOST_MSG_SCROLLBACK:=The token was on this screen for a moment: the screen and the scrollback of this window are cleared. If your terminal or tmux keeps a log of the session, clear that log too.}"
: "${AGENT_HOST_MSG_SAVED:=Done: the login is saved for the agent and tested.}"
: "${AGENT_HOST_MSG_RESTARTED:=The agent was restarted.}"
: "${AGENT_HOST_MSG_FAILED:=No working token could be read. Nothing was saved; run this command again.}"
: "${AGENT_HOST_MSG_LABEL:=--label takes letters, digits, dots, dashes and underscores only.}"
say() { echo "$AGENT_HOST_PREFIX $*"; }
# The launchd label names a file in ~/Library/LaunchAgents: no slashes, nothing else.
[[ "$LABEL" =~ ^[A-Za-z0-9._-]+$ ]] || { say "$AGENT_HOST_MSG_LABEL"; exit 1; }

FILE="$DIR/claude-oauth-token"
mkdir -p "$DIR"; chmod 700 "$DIR"
umask 077
REC="$(mktemp "$DIR/.setup-token.XXXXXX")"
trap 'rm -f "$REC"' EXIT
say "$AGENT_HOST_MSG_BROWSER"
# A very wide screen inside the recording, so the token is printed on one line and never wrapped.
if [[ "$(uname)" == "Darwin" ]]; then
  script -q "$REC" /bin/bash -c 'stty cols 1000 2>/dev/null; claude setup-token' || true
else
  script -q -c 'stty cols 1000 2>/dev/null; claude setup-token' "$REC" || true
fi
# The token was printed (even if sign-in then failed): clear the screen and the scrollback (\033[3J), and tmux's own history inside tmux.
clear 2>/dev/null || true
printf '\033[H\033[2J\033[3J'
if [[ -n "${TMUX:-}" ]]; then tmux clear-history 2>/dev/null || true; fi
say "$AGENT_HOST_MSG_SCROLLBACK"
# Candidates: the token as printed, then joined with the next lines in case the screen still wrapped it.
CANDIDATES="$(python3 -I - "$REC" <<'PY'
import re, sys
raw = open(sys.argv[1], 'rb').read().decode('utf8', 'replace')
text = re.sub(r'\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\x1b[()][A-Za-z0-9]', '', raw).replace('\r', '')
lines = text.split('\n')
seen = []
for i, line in enumerate(lines):
    m = re.search(r'sk-ant-oat[0-9A-Za-z_-]+', line)
    if not m:
        continue
    tok = m.group(0)
    if tok not in seen: seen.append(tok)
    for nxt in lines[i + 1:i + 4]:
        part = nxt.strip()
        if not re.fullmatch(r'[0-9A-Za-z_-]+', part or '!'):
            break
        tok += part
        if tok not in seen: seen.append(tok)
for tok in reversed(seen):
    print(tok)
PY
)"
# One tiny request with no tools, from an empty folder and an empty config folder, as the host runs it: does this
# token work?
works() {
  local out tmp
  tmp="$(mktemp -d)"
  mkdir -m 700 "$tmp/cwd" "$tmp/config"
  out="$(cd "$tmp/cwd" && echo "Reply ok." | CLAUDE_CONFIG_DIR="$tmp/config" CLAUDE_CODE_OAUTH_TOKEN="$1" claude -p --model "$MODEL" \
    --tools '' --strict-mcp-config --setting-sources '' --no-session-persistence --output-format json 2>/dev/null || true)"
  rm -rf "$tmp" 2>/dev/null || true
  printf '%s' "$out" | grep -q '"is_error":false'
}
while IFS= read -r TOKEN; do
  [ -n "$TOKEN" ] || continue
  if works "$TOKEN"; then
    printf '%s\n' "$TOKEN" > "$FILE"; chmod 600 "$FILE"
    say "$AGENT_HOST_MSG_SAVED"
    if command -v launchctl >/dev/null && launchctl kickstart -k "gui/$(id -u)/$LABEL" 2>/dev/null; then say "$AGENT_HOST_MSG_RESTARTED"; fi
    exit 0
  fi
done <<< "$CANDIDATES"
say "$AGENT_HOST_MSG_FAILED"
exit 1
