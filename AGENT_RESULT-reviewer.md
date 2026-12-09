# Independent review — local fix on `fix/framework-integration-lint`

Reviewed scope: local, unpushed commits `a96dae12f25aca2d951a2f3b589e1bb98c25eeac` (fix) and `7e5cf5b749e45b5d7f89dc2961d3984655691132` (docs bookkeeping). No push, no PR opened, PR #20 untouched.

## Verdict

**APPROVED** — no blocking issue found; both root causes are genuinely fixed, both regression halves are covered by negative controls, and all requested verifications reproduce locally with exit 0.

## Evidence (exact commands + exit codes)

All run from `/tmp/opencode/manic-fix` unless noted. `EXIT` is the direct command exit status; `PIPESTATUS[0]` is recorded where a pipe was used.

### Orientation / scope
| Command | Result |
|---|---|
| `git status --short` (before review) | no output, EXIT=0 — clean tree |
| `git log --oneline -6` | `7e5cf5b docs: record prepared local fix commit hash`, `a96dae1 fix(ci): make framework integration lint discover files and load JS plugins`, then pre-existing commits |
| `git show --stat a96dae12f25aca2d951a2f3b589e1bb98c25eeac` | EXIT=0; 8 files, 258 insertions, 12 deletions |
| `git show 7e5cf5b` | EXIT=0; docs-only, replaces `PENDING-FILL-AFTER-COMMIT` with literal fix hash |
| `git diff main..HEAD -- demo/` | no output, EXIT=0 |

1. **Demo / PR #20 byte identity.** `git rev-parse main:<f>` vs `HEAD:<f>` matched for all four files: `demo/.oxlintrc.json` (`fb0029cf…`), `demo/manic.config.ts` (`217b0b4d…`), `demo/wrangler.toml` (`ef963978…`), `demo/vercel.json` (`fed61cee…`). `git status --short demo/` → empty, EXIT=0. `git diff --name-only origin/main..origin/feat/cloudflare-workers` (PR #20 branch) ∩ `git diff --name-only main..HEAD` → empty. PR #20 files (`workers-build.yml`, `.oxlintrc.workers.json`, `MIGRATION_NOTES.md`, `manic.workers.config.ts`, `demo/package.json`, `build-workers.ts`, `wrangler.workers.jsonc`) are untouched.

2. **Shim.** `git ls-files -s scripts/dev/bun-node-shim/node` → `100755 618f1644… 0`; `stat -c '%a %n'` → `755`; `sh -n scripts/dev/bun-node-shim/node` → EXIT=0; `cat -A` shows `#!/bin/sh` + `exec bun "$@"` with LF endings and no CRLF. POSIX-safe, executable in the git index.

3. **Workflow wiring.** `git grep -n GITHUB_PATH -- .github/workflows` → exactly two hits: `framework-integration.yml:43` and `post-push-ci.yml:129`. Both are inside the single job named `Framework Integration` in each workflow. The value `${{ github.workspace }}/scripts/dev/bun-node-shim` is an absolute runner path (e.g. `/home/runner/work/manic/manic/...`), the file is tracked with mode 100755, so it exists after `actions/checkout@v4`. `actionlint` is not installed in this environment (`command -v actionlint` failed), so syntax was verified by careful reading: simple `run: echo "..." >> "$GITHUB_PATH"` plain scalars, no ambiguous YAML tokens.

4. **Requested verifications (re-run by me):**
   - `bun test scripts/test/core-integration/integration/lint-discovery.test.ts` → **EXIT=0** (`1 pass, 0 fail, 4 expect() calls`, 725 ms)
   - `bun run test:integration` → **EXIT=0** (`7 pass, 0 fail, 38 expect() calls, 3 files`, 5.68 s)
   - `cd /tmp/opencode/manic-fix/demo && PATH="/tmp/opencode/manic-fix/scripts/dev/bun-node-shim:$PATH" bun run build` → **EXIT=0**; output includes `Linting passed`, `Build completed successfully`, `Exporting to Vercel... done`, `Exporting to Cloudflare Pages... done`
   - `git diff --check` → **EXIT=0** (re-run twice)

5. **Regression test is load-bearing (throwaway scratch, no tracked file modified):**
   - Scratch helpers copied from `git show main:` (fixture in repo `.tmp`, no shim, no lint dep) + scratch copy of the new test → `bun test …lint-discovery-reviewer-scratch.test.ts` → **PIPESTATUS[0]=1**, failure text `No files found to lint. Please check your paths and ignore patterns.` / `Lint failed`. This proves the discovery assertion fails on the pre-fix path.
   - Scratch helpers copied from current HEAD with the shim dir removed from `smokeEnv.PATH` → same test → **PIPESTATUS[0]=1**, failure text `Failed to load JS plugin: @manicjs/lint` / `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`. This proves the plugin-load assertion fails without the shim.
   - Negative control in the real demo dir: `cd demo && bun run build` (no shim) → **PIPESTATUS[0]=1**, same `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` for `@manicjs/lint/src/index.ts`.
   - All scratch files were deleted; final `git status --short` → empty, EXIT=0; `git status --short demo/` → empty, EXIT=0.

6. **Assertions are specific.** The test hard-fails on any nonzero CLI exit, then asserts `Linting passed` and absence of `No files found to lint` and `Lint failed` — one assertion per confirmed root cause, plus an exit-code guard. `createDemoFixture()` really copies `demo/.oxlintrc.json` and runs `bun install` before the build, so the test exercises both failure modes rather than a stub.

7. **Additional quality gates (re-run by me):** `bunx oxlint --config .oxlintrc.json setup.sh scripts/` → EXIT=0; `bunx oxfmt --check --config .oxfmt.json <3 changed TS files>` → EXIT=0; `git status --short bun.lock` → empty, EXIT=0 (no lockfile drift).

8. **Docs.** `REMEDIATION.md` and `AGENT_RESULT-source-remediation.md` contain both root causes, the exact changed-file list, literal fix hash `a96dae12f25aca2d951a2f3b589e1bb98c25eeac`, `PR URL: PENDING`, and explicit commands + exit codes for the focused test, full suite, demo build, pre-fix scratch, no-shim control, oxlint, oxfmt, `git diff --check`, `sh -n`, and mode 755. No substantive claim is prose-only without an exit code or a directly observable result.

## Findings (severity + file:line)

- **No blocking or high-severity findings.**
- **LOW — pre-existing, out of scope — `.github/workflows/post-push-ci.yml:132`** (`bun run test`): on this Bun (v1.4.5) the root script `bun run -r test` prints `bun run` help and exits 0 rather than running workspace tests. Verified identical output with and without the shim (`diff` of the two logs → EXIT=0), so this fix does not introduce or worsen it. Flagging only so the operator does not mistake that step for real test coverage.
- **INFO — `.github/workflows/framework-integration.yml:43` and `post-push-ci.yml:129`**: the shim is prepended to `PATH` for all later steps in those two jobs, not only the lint step. Checked for collateral damage: no tracked `#!/usr/bin/env node` scripts; the only tracked `node -e` usage is `create-manic/package.json:35` `prepack`, which these jobs do not invoke. Local shim-in-PATH runs of the integration suite, demo build, and `bun run test` all passed. Acceptable trade-off for the fix.
- **LOW (documentation polish) — `REMEDIATION.md:99` and `AGENT_RESULT-source-remediation.md:64`**: the bookkeeping commit is recorded as `see git log -1` rather than the literal `7e5cf5b749e45b5d7f89dc2961d3984655691132`. The required fix hash is literal and correct; not blocking.
- **INFO — untracked leftover**: an ignored `.tmp/manic-smoke-4wPS6B` directory from earlier scratch work predates this review (mtime 12:53 vs. this review's 13:06–13:15). It is gitignored, untracked, and cannot affect the fixed tests (fixtures now use `os.tmpdir()`). Not a defect in the patch.

No accidental scope creep: no Vercel/Workers changes, no lint rules disabled, `demo/.oxlintrc.json` byte-identical to `main`, `bun.lock` untouched. The only added dependency is `@manicjs/lint: ^1.1.0` in the generated fixture (`test-kit-utils.ts:127`), which is required because fixtures no longer inherit repo-root `node_modules`; it already exists in `demo/package.json`.

## Caveats

- `actionlint` was unavailable, so YAML validity was established by reading both workflows rather than by a linter exit code.
- GitHub-hosted runner behavior was not executed; local equivalents were run with the same commands and PATH construction.
- Per instruction, nothing was pushed, no PR was opened, and PR #20 was not touched. The review artifact itself (`AGENT_RESULT-reviewer.md`) is untracked and is the only file I added.
- Fixture installs now resolve `@manicjs/lint` from the registry during integration tests; CI already has registry access for `bun install`, so this is not a new requirement.

## Summary

APPROVED: the additive fix resolves both confirmed root causes with load-bearing negative controls, all requested verifications reproduce with exit 0, and no files outside the intended scope (including PR #20 and demo config) were changed.
