# Cloudflare Workers migration (additive) — `demo/`

Deployed surface: `demo/`, a Manic (Bun + Hono + React) fullstack app.

This migration is additive only. `demo/wrangler.toml`, `demo/vercel.json`, and `demo/manic.config.ts` are unchanged. Worker-specific configuration lives in `demo/wrangler.workers.jsonc` and `demo/manic.workers.config.ts`.

## Build

```bash
cd demo
bun install
bun run lint:workers
bun run build:workers
```

`build:workers` runs `scripts/build-workers.ts`, which calls the Manic bundler with a Workers-only provider set and writes `dist/` plus `dist/_worker.js`. A `.assetsignore` is generated so `_worker.js` is not uploaded as a static asset.

## Wrangler

Worker name: `manic`

```bash
cd demo
wrangler deploy --dry-run --config wrangler.workers.jsonc
wrangler deploy --config wrangler.workers.jsonc
```

Dry-run passed locally (Wrangler 4.169.1). Deployed Worker:

- https://manic.marban.workers.dev

Verified HTTP 200 on `/` and an app route (`/foo`, SPA fallback).

## Lint

The Vercel build failure was caused by Node 24 refusing type-stripping for `@manicjs/lint/src/index.ts` under `node_modules`. `demo/.oxlintrc.workers.json` omits the JS plugin and the Manic-specific rules that depend on it; `.oxlintrc.json` is unchanged.

## Untouched files

- `demo/wrangler.toml` (pre-existing Cloudflare Pages config)
- `demo/vercel.json`
- `demo/manic.config.ts`

## Baseline failures (pre-existing, not introduced by this PR)

- `Framework Integration` fails on unmodified `main` too (workflow run `47785410607`, `workflow_dispatch` on `main`): `No files found to lint. Please check your paths and ignore patterns.` → `Lint failed` during `demo` build. This is the same class of failure as the PR run `47785121742`; the additive patch does not modify `demo/.oxlintrc.json` or `demo/manic.config.ts`.
- `Vercel` deployment fails on `main` baseline deployment `dpl_FEEATQGbMEwYqW3ApTqcH8AdZ7kh` (state `ERROR`) and on this PR's deployment `dpl_79Znizmm7ww4WstAXqcWiBQActzQ` with the same root cause: `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` for `@manicjs/lint/src/index.ts` under `node_modules`. This PR does not change `demo/vercel.json` or Vercel project settings.
