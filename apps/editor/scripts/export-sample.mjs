// Writes samples/three-orange-balls.html from the sample project (src/sample/threeOrangeBalls.ts).
// Run with `pnpm sample:export` after changing the sample, the engine or the export.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const at = (rel) => fileURLToPath(new URL(rel, import.meta.url));

const { module } = await runnerImport(at('./sampleHtml.ts'), { configFile: false, logLevel: 'warn' });
const html = await module.sampleHtml(at('../../../packages/engine/src/export/runtime.ts'));

const out = at('../../../samples/three-orange-balls.html');
await mkdir(at('../../../samples/'), { recursive: true });
await writeFile(out, html);
console.log(`Wrote ${out}: ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
