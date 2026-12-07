import { buildApplication } from '@manicjs/bundler';
import { discoverRoutes, writeRoutesManifest } from '../node_modules/manicjs/src/server/lib/discovery.ts';
import { oxcPlugin } from '../node_modules/manicjs/src/cli/plugins/oxc.ts';
import bunPluginTailwind from 'bun-plugin-tailwind';

const userModule = await import('../manic.workers.config.ts');
const userConfig = userModule.default ?? userModule;

const config = {
  mode: userConfig.mode ?? 'fullstack',
  app: { name: 'Manic', ...(userConfig.app ?? {}) },
  build: { outdir: userConfig.build?.outdir ?? '.manic', ...(userConfig.build ?? {}) },
  plugins: userConfig.plugins ?? [],
  providers: userConfig.providers ?? [],
};

const dist = config.build.outdir;

const summary = await buildApplication({
  config,
  dist,
  runLint: true,
  lintConfigPath: '.oxlintrc.workers.json',
  writeRoutesManifest: async () => await writeRoutesManifest('app/~routes.generated.ts'),
  discoverPageRoutes: async () =>
    (await discoverRoutes()).map(route => ({
      path: route.path,
      filePath: route.filePath,
      dynamic: route.path.includes(':'),
    })),
  clientPlugins: [oxcPlugin(), bunPluginTailwind],
  serverPlugins: [oxcPlugin()],
  plugins: config.plugins,
  providers: config.providers,
});

// The cloudflare() provider generates dist/_worker.js with only the app/api
// mounts plus an app.all("/*") catch-all that serves assets (404 -> /index.html).
// That catch-all swallows /api/_manic/image, which <Image> points local images
// at. Manic's Bun server handles that route with Bun.file() and Bun's native
// image engine, neither of which exists in workerd, so inject a pass-through
// handler (original asset bytes + content-type, the documented SVG behaviour)
// before the catch-all, and answer unmatched /api/* with JSON 404 instead of
// index.html. Pairs with assets.run_worker_first ["/api/*"] in
// wrangler.workers.jsonc so /api/* reaches this worker before asset fallback.
const workerPath = 'dist/_worker.js';
const workerCode = await Bun.file(workerPath).text();
const catchAllAnchor = '// Serve static assets from Cloudflare Pages';
if (!workerCode.includes(catchAllAnchor))
  throw new Error('Worker catch-all anchor not found in dist/_worker.js');
if (!workerCode.includes('/api/_manic/image')) {
  const imageHandler = `
app.get("/api/_manic/image", async (c) => {
  const url = new URL(c.req.url);
  const imageUrl = url.searchParams.get("url");
  if (!imageUrl) return c.json({ error: "Missing url parameter" }, { status: 400 });
  const isLocal = !(imageUrl.startsWith("http://") || imageUrl.startsWith("https://") || imageUrl.startsWith("//"));
  let upstream;
  if (isLocal) {
    const path = imageUrl.startsWith("/") ? imageUrl : "/" + imageUrl;
    upstream = await c.env.ASSETS.fetch(new URL(path, c.req.url));
  } else {
    upstream = await fetch(imageUrl);
  }
  if (!upstream.ok) return c.json({ error: "Image not found" }, { status: upstream.status === 404 ? 404 : 502 });
  const contentType = (upstream.headers.get("content-type") || "").split(";")[0].trim();
  if (!contentType.startsWith("image/")) return c.json({ error: "Image not found" }, { status: 404 });
  return new Response(await upstream.arrayBuffer(), { headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=31536000, immutable" } });
});
app.all("/api/*", (c) => c.json({ error: "Not Found" }, { status: 404 }));
`;
  await Bun.write(
    workerPath,
    workerCode.replace(catchAllAnchor, imageHandler + '\n' + catchAllAnchor),
  );
}

await Bun.write('dist/.assetsignore', '_worker.js\n');
console.log(`Build completed: ${dist}/`);
console.log(`client=${summary.clientSize} server=${summary.serverSize} total=${summary.totalSize}`);
