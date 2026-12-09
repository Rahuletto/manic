# Source remediation — Framework Integration lint failure

Status: DONE locally (2026-12-08). Work confined to `/tmp/opencode/manic-fix`
(branch `fix/framework-integration-lint`). No push, no PR opened.

## Confirmed root causes (given, reproduced locally)
1. `newFixtureRoot()` in `scripts/test/core-integration/helpers/test-kit-context.ts`
   created fixtures inside `<repoRoot>/.tmp`, excluded by root `.gitignore`
   (line 61, `.tmp`). Freshly resolved oxlint 1.97 in a fixture finds zero files
   for `"."`, prints "No files found to lint...", exits 1. `!*` cannot
   re-include files under an excluded parent directory. Demo's oxlint is 1.63.
2. `demo/.oxlintrc.json` declares `jsPlugins: [{name:"manic",specifier:"@manicjs/lint"}]`.
   Published `@manicjs/lint@1.1.0` main is `./src/index.ts` in node_modules.
   Oxlint loads JS plugins with `node` from PATH: node v26.13.1 fails with
   `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`, node v20.20.2 with
   `ERR_UNKNOWN_FILE_EXTENSION .ts`. A checked-in `node` shim that execs bun
   resolves it.

Additional finding: after moving fixtures out of the repo, `@manicjs/lint` was
no longer found via the repo-root `node_modules`; HEAD's fixture never declared
it. Added explicitly to fixture deps (mirrors `demo/package.json`).

## Changed files and why
- `scripts/test/core-integration/helpers/test-kit-context.ts` — fixtures now
  created with `mkdtemp(join(tmpdir(), 'manic-smoke-'))`, keeping
  `trackCleanupDir` cleanup; added `bunNodeShimDir` constant. Fixes cause 1.
- `scripts/test/core-integration/helpers/test-kit-utils.ts` — shim dir prepended
  to `smokeEnv.PATH` (fixes cause 2 for integration tests); fixture declares
  `@manicjs/lint: ^1.1.0` so the copied `.oxlintrc.json` resolves locally.
- `scripts/dev/bun-node-shim/node` — new executable (755) POSIX sh: `exec bun "$@"`.
- `scripts/test/core-integration/integration/lint-discovery.test.ts` — new
  focused regression test (create fixture → CLI build → exit 0, `Linting passed`,
  no `No files found to lint`, no `Lint failed`), 180 s timeout.
- `.github/workflows/framework-integration.yml` — after Install dependencies,
  append `${{ github.workspace }}/scripts/dev/bun-node-shim` to `$GITHUB_PATH`.
- `.github/workflows/post-push-ci.yml` — same wiring in `framework-integration` job.
- `REMEDIATION.md`, `AGENT_RESULT-source-remediation.md` — evidence/report.

Unchanged: `demo/.oxlintrc.json` (jsPlugins + all manic/* rules preserved),
Vercel/Cloudflare behavior, `bun.lock` (reverted), no rules disabled.

## Commands + exit codes
From `/tmp/opencode/manic-fix`:
- `git checkout -- bun.lock` → EXIT=0; `git status --short` → EXIT=0, bun.lock
  clean, only intended files + docs; reverted again after `bunx` → EXIT=0.
- `bun test scripts/test/core-integration/integration/lint-discovery.test.ts -t 'lint discovers fixture files and loads the manic JS plugin'`
  → EXIT=0 (1 pass, 0 fail, 4 expects).
- `bun run test:integration` → EXIT=0 (7 pass, 0 fail, 38 expects, 3 files;
  no unrelated failures).
- `cd /tmp/opencode/manic-fix/demo && PATH="/tmp/opencode/manic-fix/scripts/dev/bun-node-shim:$PATH" bun run build`
  → EXIT=0 (`Linting passed`, `Build completed successfully`, Vercel and
  Cloudflare export steps completed).
- Pre-fix scratch test with `git show HEAD:` helpers → EXIT=1 with
  `No files found to lint...`; scratch files deleted, tracked tree untouched.
- Demo build without shim → `PIPESTATUS[0]=1`,
  `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` (shim is load-bearing).
- `bunx oxlint --config .oxlintrc.json setup.sh scripts/` → EXIT=0.
- `bunx oxfmt --check --config .oxfmt.json <3 changed TS files>` → EXIT=0.
- `git diff --check` → EXIT=0; staged diff check → EXIT=0.
- `sh -n scripts/dev/bun-node-shim/node` → EXIT=0; mode 755.
- `git status --short demo/.oxlintrc.json` → empty (unchanged).

## Commit
- Fix commit: `a96dae12f25aca2d951a2f3b589e1bb98c25eeac`
- Docs hash-recording commit: see `git log -1` (HEAD)
- Push/PR: NOT DONE. PR URL: PENDING (boss fills).

## Caveats
- `opencode plugin list` reports "No plugins found" (no `host-recorder`);
  documented remedy: ensure `"plugins": ["./plugins/host-recorder"]` and restart.
  `~/.config/opencode/tools/tool-selftest.mjs` does not exist, so no selftest ran.
  Not a security engagement, so the engagement verifier gate was not used.
- The shim is deliberately scoped to integration tests and the two Framework
  Integration jobs via PATH; it does not alter app runtime/deploy behavior.
- Fixture now depends on registry `@manicjs/lint@^1.1.0` (already a demo dep);
  CI needs registry access, which it already has for `bun install`.

## Summary
Added a Bun-backed `node` shim, moved smoke fixtures out of the gitignored `.tmp`, and declared the lint plugin explicitly, with a focused regression test; all local integration and demo-build checks now pass and a local commit is prepared without pushing.
