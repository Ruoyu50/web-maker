import { buildExportHtml } from '../../../packages/engine/src/export/html';
import { bundleRuntime } from '../build/pageRuntime';
import { createSampleProject } from '../src/sample/threeOrangeBalls';

/** The sample page exported exactly as the editor's Export button would. */
export async function sampleHtml(runtimeEntry: string): Promise<string> {
  return buildExportHtml(createSampleProject(), await bundleRuntime(runtimeEntry));
}
