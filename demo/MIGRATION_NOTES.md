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
