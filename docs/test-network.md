# Test network

A separate network for developers: try changes there, by hand or with automated evals, without touching real
accounts. It has its own relay (a separate Cloudflare Worker, `via-relay-staging`, with its own Durable Objects) and
its own web site.

## Rules

1. **A profile belongs to one network for life.** The vault is stamped `production` or `canary` when it is created
   (`loadVault` in `core/identity.js`). Opening it as the other network fails (`NETWORK_MISMATCH`). Vaults from before
   the stamp are production.
2. **Each network uses only its own relay.** `RemoteChat.configure`, the single place a relay is set, refuses the
   staging relay in a production profile and anything but the staging relay in a test profile, failover relays
   included (`relayAllowed` in `core/remote.js`). At start, a relay from the other network is dropped.
3. **The network comes from the profile, never from the screen.** `relay.environment` is read-only; the test-network
   banner and dialog marks are derived from it.
4. **No second-factor shortcut.** Test accounts enrol a real, random authenticator; the eval runner keeps the seed next
   to the profile and computes codes the way a phone would. `requireStepup` has no test branch.
5. **The staging relay token is public** (the staging site serves it), so it grants nothing special: limits are not
   lifted by it.

## Using it

- **Desktop:** **Settings → Test network → Open** (*Ajustes → Red de pruebas → Abrir*). It is the same app started
  with `--canary`: its own folder (`<userData>/canary`), its own single-instance lock and port, and it ignores `via:`
  links. For a scratch profile: `VIA_USER_DATA_DIR=<dir> npx electron . --canary`.
- **Android:** a separate test-network build, *Vía Pruebas*, installs next to the regular app.
- **Evals:** `npm run eval:canary` starts three Node cores on the test network and checks: the network guard, relay
  connection, directory, contacts, a 1:1 message, the message showing up in the real screen in headless Chrome, a group
  (create, accept, both ways), the second factor (a sensitive action refused without approval and accepted with it; a
  reused code refused), email codes, and the account mirror (a second device joins with phrase + authenticator and
  receives messages, contacts, groups and channels). Reports go to `~/.cache/via-eval-canary/reports/`. Accounts are
  reused between runs (`VIA_EVAL_DIR`) because the staging relay limits new accounts per day.
  `VIA_EVAL_ONLY=<scenario names, comma-separated>` runs a subset.
- **Environment variables:** `VIA_RELAY_ENDPOINT` is not read. `VIA_RELAY_TOKEN` is used only by test profiles (to
  skip fetching the public staging configuration).

## Devices of the other network

- A test device says so in its descriptor and LAN announcement (`network: 'canary'`); a production device says
  nothing, so older apps stay compatible. `core.sameNetwork(peer)` is required when listing nearby devices, when asking
  to pair, when receiving a pair request (`/peer/pair`) and when receiving a pair offer through the relay. The claim is
  not authenticated: it prevents mistakes; the separate relays are what keep the networks apart.
- Encrypted backups carry the network and are refused by a profile of the other one (they are also encrypted with the
  account key, which differs).
- Account recovery looks the account up on the profile's own relay, so a real account cannot be recovered into a test
  profile.
- **Call signalling** goes only to the profile's own relay, and the screen's Content-Security-Policy allows only that
  relay. Signalling is **not authenticated** yet: anyone with the relay token and a `@nick` can ring that nick's
  devices under any name, read the SDP and answer. Until signals are signed (or carried over the paired-device
  channel), ringing screens do not claim the call is encrypted.
- Test accounts expire: with `VIA_ACCOUNT_TTL_DAYS` (30 on the staging relay, never set in production) a directory
  entry not published again for that long counts as gone and its `@nick` is free (`directoryView` in
  `infra/relay/directory.js`). Devices publish again when they connect, so accounts in use never expire.
- Invite and share links built by the screen use the site of the profile's network.
- The staging relay is meant to hold only the `VIA_RELAY_TOKEN` and `VIA_LIMIT_EXEMPT_IPS` secrets, and no production
  or Telegram secrets. Secrets are set at deployment, so this cannot be checked from the repository.

## Tests and evals

- **Pull request gate, offline and deterministic:** `npm test` (logic, crypto, shared vectors, fault injection,
  negative security checks) and `npm run test:java` (`scripts/java-interop.sh`: the Android Java core against the Node
  core and the shared vectors; jars from Maven Central pinned by SHA-256; needs JDK 17). Both run in
  `.github/workflows/ci.yml`.
- **Evals, never a pull request gate:** `npm run eval:canary` against the real staging relay. Each scenario has a time
  budget and one retry (a pass on the second attempt is reported as flaky); `VIA_EVAL_RUNS=N` repeats the run; each run
  writes a JSON report and one line in `history.jsonl` (commit, relay version, result and time per scenario). They run
  nightly and on demand in `.github/workflows/eval-canary.yml`. Test accounts and their authenticators live in the
  GitHub Actions cache (staging only; a workflow change in a pull request could read them, which exposes only test
  accounts).
- **Email codes in evals:** the app generates and checks the code as always; the runner receives the email instead of
  sending it. No fixed code, nothing special on the relay.

## Not done yet

- The network in `via:` invite links on Android; calls and notifications labelled as test-network on Android.
- A CI secret to lift the per-day account limit (the Actions cache keeps eval accounts, so it is not needed yet).
- More evals: the web and Electron screens through the Chrome DevTools Protocol, then Android; calls with fake media
  devices; interface evals with a model as judge, as advisory only. Source-grep UX tests will be retired only after
  interface evals have been stable for weeks.
