import { build, type Plugin } from 'vite';

/*
 * The exported page needs the engine and GSAP as ONE classic script it can inline. This plugin
 * offers it to the editor as a string: `import runtime from 'virtual:mg-page-runtime'`.
 * It runs a separate Vite library build (format "iife", minified, nothing written to disk)
 * of packages/engine/src/export/runtime.ts, once, and again after engine or schema sources
 * change in dev.
 */

export const RUNTIME_MODULE = 'virtual:mg-page-runtime';
const RESOLVED = `\0${RUNTIME_MODULE}`;

/** Absolute path of a folder relative to another one (resolves `..`). */
export const resolveDir = (base: string, rel: string) => decodeURIComponent(new URL(rel, `file://${base.replace(/\/?$/, '/')}`).pathname);

/** Bundle the runtime entry into one minified classic script. */
export async function bundleRuntime(entry: string): Promise<string> {
  const result = await build({
    configFile: false,
    envDir: false,
    logLevel: 'warn',
    mode: 'production',
    build: {
      write: false,
      minify: true,
      sourcemap: false,
      copyPublicDir: false,
      reportCompressedSize: false,
      lib: { entry, formats: ['iife'], name: 'MGPage', fileName: () => 'runtime.js' },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  for (const out of outputs) {
    if (!('output' in out)) continue;
    for (const chunk of out.output) if (chunk.type === 'chunk') return chunk.code;
  }
  throw new Error('mg-page-runtime: the build produced no script');
}

export function pageRuntime(): Plugin {
  let packages = '';
  let code: Promise<string> | null = null;
  const runtime = () => {
    code ??= bundleRuntime(`${packages}engine/src/export/runtime.ts`).catch((err) => {
      code = null;
      throw err;
    });
    return code;
  };
  return {
    name: 'mg-page-runtime',
    configResolved(config) {
      packages = resolveDir(config.root, '../../packages/');
    },
    resolveId: (id) => (id === RUNTIME_MODULE ? RESOLVED : undefined),
    async load(id) {
      if (id !== RESOLVED) return;
      return `export default ${JSON.stringify(await runtime())};`;
    },
    configureServer(server) {
      const sources = [`${packages}engine/src/`, `${packages}schema/src/`];
      server.watcher.on('change', (file) => {
        if (!sources.some((dir) => file.startsWith(dir))) return;
        code = null;
        const graph = server.environments.client.moduleGraph;
        const mod = graph.getModuleById(RESOLVED);
        if (mod) graph.invalidateModule(mod);
      });
    },
  };
}
