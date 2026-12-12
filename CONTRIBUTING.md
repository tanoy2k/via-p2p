# Contributing to Vía

Thanks for your interest in Vía. Bug reports, fixes, tests, documentation and ideas are all welcome.
By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

- **Bugs and ideas:** open an issue with the bug report or feature request form.
- **Security vulnerabilities:** never in a public issue. Report them privately as described in [SECURITY.md](SECURITY.md).
- **Larger changes** (protocol, cryptography, storage format, new platforms): open an issue first so the approach can be
  agreed on before you write a lot of code.

## Setting up

You need [Node.js](https://nodejs.org/) 24 (what CI uses; the core and the tests need ML-KEM-768 in `node:crypto`), npm
and git.

```bash
git clone https://github.com/tanoy2k/via-p2p.git
cd via-p2p
npm ci
npm start          # desktop app (Electron)
```

Other entry points:

| Command | What it does |
| --- | --- |
| `npm run web` | Local core plus the web interface in the browser |
| `npm run dev` | Development core with unprotected keys in `.via-dev/` (never use it with real data) |
| `npm run cli` | Command-line client |
| `npm run mcp` | MCP server for AI agents |

Android lives in `android/` (Java, JDK 17, Android SDK 36); see [android/README.md](android/README.md). The Cloudflare
relay lives in `infra/relay/`. The test network for trying changes without touching real accounts is described in
[docs/test-network.md](docs/test-network.md).

## Tests

Run both suites before opening a pull request; CI runs them on every pull request.

```bash
npm test           # Node test runner: core logic, cryptography, test vectors, protocol and UI checks
npm run test:java  # Android Java core against the Node core and the shared vectors (needs JDK 17)
```

`npm run test:java` downloads two jars from Maven Central once (checked by SHA-256) and caches them in
`~/.cache/via-java-interop`. Run it whenever you touch Android Java code or anything shared with it (wire formats,
account and group crypto, invite links, sync).

Please add or update tests with your change. New tests go in `test/` as `*.test.js`.

CI also runs `node scripts/check-public-tree.mjs`, which fails if a tracked file contains things that do not belong in a
public repository: personal e-mail addresses, home-folder paths, LAN addresses outside tests, private hostnames,
binaries or signing material. Use `example.com` addresses, `192.0.2.x` addresses and placeholder names in docs and code.

## Code style

- Code, comments and documentation are in English. Text the user sees in the app stays in Spanish.
- Match the style of the file you are editing. Keep changes focused; unrelated refactors belong in their own pull
  request.
- Never commit secrets, tokens, keystores or personal data. Keys and credentials come from environment variables or
  the operating system's secure storage.

## Commits and pull requests

1. Fork the repository and create a branch from `main` (`fix/...`, `feat/...`, `docs/...`).
2. Write commit messages and the pull request title in [Conventional Commits](https://www.conventionalcommits.org/)
   style, for example `fix(sync): resume after a trimmed log` or `docs: explain the test network`.
3. Sign off every commit (see below).
4. Open a pull request against `main` and fill in the template. CI must be green before it is merged; pull requests are
   squash-merged.

### Sign-off (DCO)

Every commit in a pull request must carry a `Signed-off-by` line. By adding it you certify the
[Developer Certificate of Origin](https://developercertificate.org/): that you wrote the change or otherwise have the
right to submit it under the project's MIT license. CI rejects pull requests with commits that are not signed off.

Add it with `-s`:

```bash
git commit -s -m "fix(chat): keep the draft when switching chats"
```

which appends a line with the name and e-mail from your git configuration:

```text
Signed-off-by: Your Name <you@example.com>
```

If you would rather not publish your e-mail address, use your GitHub noreply address
(`<id>+<username>@users.noreply.github.com`, shown in your GitHub e-mail settings) as `user.email`.

Forgot to sign off? Fix the last commit with `git commit --amend -s --no-edit`, or every commit on your branch with
`git rebase --signoff main`, then force-push the branch.

## License

Vía is released under the [MIT License](LICENSE). Contributions are accepted under the same license.
