import { buildExportHtml } from '@mg/engine';
import type { Project } from '@mg/schema';
import { exportFileName } from './exportName';

/**
 * Download the page as one self-contained HTML file. The runtime (engine + GSAP, ~120 KB) is
 * loaded only now, the first time something is exported.
 */
export async function exportPage(project: Project): Promise<{ fileName: string; bytes: number }> {
  const { default: runtime } = await import('virtual:mg-page-runtime');
  const blob = new Blob([buildExportHtml(project, runtime)], { type: 'text/html' });
  const fileName = exportFileName(project.name);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { fileName, bytes: blob.size };
}
