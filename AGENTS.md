# Tracepad — agent guide

LLM observability and evals in a single binary: a self-hosted, OTLP-native
store for LLM/agent traces, prompts, datasets and scores.
Single Go binary, embedded SQLite, UI/CLI/MCP as thin clients over one read
API. This file routes; it does not duplicate what specs and docs say.

## Current status

Shipped through [spec 054](specs/054-tracepad-upgrade.md) (binary upgrades)
and [spec 053](specs/053-agent-first-onboarding.md) (agent onboarding).
See [implementation history](AGENT-REFERENCE.md#implementation-history) for earlier changes.
Keep this summary short when shipping a spec. Put details in the spec.

## Process

- **Spec-first.** A feature is implemented against a spec in `specs/`
  (`NNN-name.md`). Deviating from the spec during implementation means adding
  a dated entry to that spec's Decisions log — not silently diverging, and
  not rewriting history.
- **The spec outranks code and tests.** A red test is a question, not a
  command: do not "green" code against a stale test. Intentional behavior
  changes update the test *and* the Decisions log.
- **Docs ship in the same PR** as the behavior they describe.
- **Versions come from the registry, not from memory.** Adding a
  dependency, a tool, an action or a base image — or moving one to a new
  major — starts from the newest stable release as its registry lists it
  that day: `npm view <pkg> dist-tags`, `go list -m -versions <module>`,
  `uvx pip index versions <pkg>` (PyPI), `gh release list -R <owner>/<action>`,
  the image's tags on its registry. What a model remembers is months behind
  the registry, commands included. Taking anything but the newest stable is a
  decision, and goes in the Decisions log of the spec it belongs to with its
  reason — spec 032 #15 is the example: vitest 3, because 4 broke the
  resolver of the npm that Node 22 ships.
- **Trunk-based PR flow**: short-lived branch → PR → squash-merge. PR titles
  follow Conventional Commits (they become the commit history).
- **`make upgrade-integration` before pushing a change to `internal/upgrade/`,
  `internal/store/`, `internal/server/`, `cmd/tracepad/`, `internal/config/`,
  `agent/skills/`, `scripts/install.sh` or its test, the `Dockerfile`,
  `.goreleaser.yaml`, `go.mod`, `go.sum`, the `Makefile` or the CI workflow**:
  the upgrade against real servers
  (spec 054 #27), about two minutes, out of the gate; CI runs it on those
  paths too.
- **Run what you touched, not everything, until the push.** While iterating:
  `go test ./internal/<package>/` for the package you changed, `npx vitest run
  <file>` for the component, `npx playwright test <spec>` for the flow. The
  full Go suite, the full interface suite and the full Playwright run are
  each once per push — the pre-push hook runs the first two, and CI runs
  all three. A day of work was measured at 88 full Playwright runs, 71
  minutes of a 380-minute session; the pre-commit hook's full gate cost
  another 17 minutes over 25 commits.
- **Long output goes to a file, once.** `npx playwright test > /tmp/e2e.log
  2>&1; tail -20 /tmp/e2e.log` — then `grep` the file for the next question.
  Re-running a seven-minute suite to read a different part of its output is
  the single most expensive habit in the transcripts.
- **Push, then report.** After `git push`, tell whoever asked for the work
  that the PR is up; do not sit in `gh pr checks --watch` — the person or
  agent coordinating watches CI, and the session is free for the next thing.
- Stage git changes with explicit paths (never `git add -A`); review
  `git diff --cached --name-only` before committing.
- **A script or test that makes a git repository of its own sources
  `scripts/lib/isolated-git.sh`** (`isolated_git_sandbox`, `scratch_repo`) and
  never calls `git init` bare. The gate runs from the pre-push hook, whose
  `GIT_DIR` names the real repository — in a linked worktree, the shared one —
  and an unisolated `git init` or `git config` there rewrote the shared
  `.git/config` twice (`core.bare = true`, a test identity), which breaks git in
  every worktree. `make gate` runs under `scripts/gate-guard.sh`, which fails and
  names the key if the repository is different afterwards.

## Where things are

Read the matching row in the [component map](AGENT-REFERENCE.md#where-things-are)
before changing a feature. Start with its spec and relevant Decisions.

| Area | Entry points |
|---|---|
| Server and persistence | `cmd/tracepad/`, `internal/server/`, `internal/store/`, `internal/mapping/` |
| Clients | `internal/client/`, `internal/cli/`, `internal/mcpserver/`, `ui/src/` |
| SDKs and agent integration | `sdk/go/`, `sdk/js/`, `sdk/python/`, `agent/skills/tracepad/` |
| Documentation and builds | `docs/`, `mkdocs.yml`, `Makefile`, `scripts/`, `.github/workflows/` |

## Commands

- See the [command reference](AGENT-REFERENCE.md#commands) for prerequisites,
  test scope and release checks. Run commands from the repository root unless indicated.
- Use Node.js 24 matching `ui/package.json` for UI work, commits that trigger UI
  checks and the full gate. Refresh dependencies with `npm ci` in the affected
  package after lockfile changes. The JS SDK has its own Node test matrix.
- Run `make build` before testing the embedded UI in a browser. Format the Go
  files you edited with `gofmt -w` before testing.
- For a fresh Go SDK end-to-end run after server changes, unset
  `SDK_SKIP_E2E` and `TRACEPAD_BINARY`, then run `scripts/sdk-go-test.sh -count=1`.
- `make ensure-hooks` installs missing Git hooks. Keep existing custom hooks.
  Run `make doc-anchors` after moving documentation sections.

## Releasing

Read the full [release checklist](AGENT-REFERENCE.md#releasing) before any
release work. It covers version tags, required checks, publishing and recovery.
