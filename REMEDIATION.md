# Framework Integration lint remediation — evidence log

## Status
FIXED locally (2026-12-08). Local commit prepared; **not pushed, no PR opened**.
PR URL: **PENDING** (boss fills after review).

## Task
Fix the pre-existing "Framework Integration" CI failure in `Rahuletto/manic`
(also failing on unmodified main). Do not touch PR #20 / `feat/cloudflare-workers`,
and do not change Vercel or Cloudflare Workers behavior. All changes are additive
and no lint rule is disabled (`demo/.oxlintrc.json` is unchanged).

## Confirmed root cause (both parts)
1. **Fixture discovery.** `newFixtureRoot()` created fixtures at
   `<repoRoot>/.tmp/manic-smoke-*/app-under-test`. Root `.gitignore` line 61
   (`.tmp`) makes oxlint 1.97 — freshly resolved by `bun install` inside the
   fixture — find zero files for `"."`, print
   `No files found to lint. Please check your paths and ignore patterns.`, and
   exit 1. A local `!*` .gitignore cannot re-include files under an excluded
   parent directory. (Demo's oxlint 1.63 is older and did not reproduce it.)
2. **JS plugin runtime.** `demo/.oxlintrc.json` declares
   `jsPlugins: [{ name: "manic", specifier: "@manicjs/lint" }]`; published
   `@manicjs/lint@1.1.0` has `main: ./src/index.ts` inside node_modules. Oxlint
   loads JS plugins with `node` from PATH: node v26.13.1 fails with
   `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`, node v20.20.2 with
   `ERR_UNKNOWN_FILE_EXTENSION .ts`. A `node` shim that execs bun makes it work.

Additional finding during implementation: once fixtures moved to the OS temp
dir, `@manicjs/lint` was no longer reachable by walking up to the repo-root
`node_modules` (HEAD's fixture package.json never declared it). It is now
declared explicitly in the fixture, matching `demo/package.json` and the
`create-manic` template.

## Exact changed files
- `scripts/test/core-integration/helpers/test-kit-context.ts` — `newFixtureRoot()`
  uses `node:os` `tmpdir()` + `mkdtemp()`; still calls `trackCleanupDir()`.
  Added `bunNodeShimDir` constant.
- `scripts/test/core-integration/helpers/test-kit-utils.ts` — prepend the shim
  directory to `smokeEnv.PATH`; declare `@manicjs/lint: ^1.1.0` in the fixture's
  package.json so the copied `.oxlintrc.json` jsPlugins specifier resolves
  locally.
- `scripts/dev/bun-node-shim/node` — new executable POSIX shim:
  `exec bun "$@"`.
- `scripts/test/core-integration/integration/lint-discovery.test.ts` — new
  focused regression test: create fixture, run CLI build, assert exit code 0,
  `Linting passed`, and absence of `No files found to lint` / `Lint failed`
  (180 s timeout).
- `.github/workflows/framework-integration.yml` — after Install dependencies,
  append `${{ github.workspace }}/scripts/dev/bun-node-shim` to `$GITHUB_PATH`.
- `.github/workflows/post-push-ci.yml` — same step in the
  `framework-integration` job.
- `REMEDIATION.md` — this log. `AGENT_RESULT-source-remediation.md` — agent report.

Explicitly unchanged: `demo/.oxlintrc.json`, Vercel/Cloudflare export code,
`bun.lock` (reverted), all manic/* rules and jsPlugins config.

## Commands and results (exact command + EXIT)
All run from `/tmp/opencode/manic-fix` unless noted; branch
`fix/framework-integration-lint`.

1. Lockfile revert and status:
   - `git checkout -- bun.lock` → EXIT=0
   - `git status --short` → EXIT=0; only intended files, `REMEDIATION.md`, and
     `AGENT_RESULT-source-remediation.md` (plus the new shim and test file).
     `bun.lock` absent from the list. Re-run after `bunx` calls → EXIT=0.
2. Focused regression test (final state):
   - `bun test scripts/test/core-integration/integration/lint-discovery.test.ts -t 'lint discovers fixture files and loads the manic JS plugin'`
     → EXIT=0 (`1 pass, 0 fail, 4 expect() calls`).
3. Full integration suite:
   - `bun run test:integration` → EXIT=0 (`7 pass, 0 fail, 38 expect() calls,
     3 files`). No unrelated or environmental failures.
4. Demo build with shim:
   - `cd /tmp/opencode/manic-fix/demo && PATH="/tmp/opencode/manic-fix/scripts/dev/bun-node-shim:$PATH" bun run build`
     → EXIT=0; output contains `Linting passed`, `Build completed successfully`,
     `Exporting to Vercel... done`, `Exporting to Cloudflare Pages... done`.
5. Pre-fix / negative controls (evidence the fix is load-bearing):
   - Scratch test using `git show HEAD:` copies of both helpers (fixtures in
     repo `.tmp`, no shim, no explicit lint dependency):
     `bun test scripts/test/core-integration/integration/lint-discovery-prefix-scratch.test.ts -t 'pre-fix lint discovery and plugin load'`
     → EXIT=1 with `No files found to lint. Please check your paths and ignore patterns.`
     (scratch files deleted afterwards; no tracked file touched).
   - `cd /tmp/opencode/manic-fix/demo && bun run build 2>&1 | tail -25` (no shim)
     → `PIPESTATUS[0]=1`, `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` for
     `@manicjs/lint/src/index.ts`.
   - Intermediate state (fixture root fixed but shim/dependency absent):
     focused test → EXIT=1 with `Cannot find module '@manicjs/lint'`.
6. Quality gates:
   - `bunx oxlint --config .oxlintrc.json setup.sh scripts/` → EXIT=0
     (same command as CI `lint-root`; new test uses the existing ANSI-regex
     disable-comment convention rather than disabling any rule).
   - `bunx oxfmt --check --config .oxfmt.json scripts/test/core-integration/helpers/test-kit-context.ts scripts/test/core-integration/helpers/test-kit-utils.ts scripts/test/core-integration/integration/lint-discovery.test.ts`
     → EXIT=0.
   - `git diff --check` → EXIT=0.
   - `git status --short demo/.oxlintrc.json` → no output (unchanged).
   - Shim: `sh -n scripts/dev/bun-node-shim/node` → EXIT=0; mode `755`.

## Local commit
- Fix commit: `a96dae12f25aca2d951a2f3b589e1bb98c25eeac`
- Follow-up bookkeeping commit (records the fix hash in docs): see `git log -1`
- Push: `git push -u origin fix/framework-integration-lint` → EXIT=0 (new remote branch).
- PR URL: https://github.com/Rahuletto/manic/pull/21 (target `main`, created
  with `gh pr create --base main --head fix/framework-integration-lint` → EXIT=0).
- Independent review: `AGENT_RESULT-reviewer.md` → APPROVED, no blocking findings.
- Live PR check: `gh run watch 48012445899 --interval 15 --exit-status` → EXIT=0;
  Framework Integration conclusion `success` on head `322d526`
  (https://github.com/Rahuletto/manic/actions/runs/48012445899).
