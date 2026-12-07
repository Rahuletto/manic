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

await Bun.write('dist/.assetsignore', '_worker.js\n');
console.log(`Build completed: ${dist}/`);
console.log(`client=${summary.clientSize} server=${summary.serverSize} total=${summary.totalSize}`);
