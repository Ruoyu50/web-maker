import type { Project } from '@mg/schema';
import { PAGE_CSS, PAGE_CSS_ID } from '../render/layout';

/** id of the <script type="application/json"> holding the page data. */
export const PROJECT_DATA_ID = 'mg-project';

/**
 * The exported page: one HTML file with everything inlined, so it works offline and from a
 * double-click (file://).
 * - the page CSS (the same PAGE_CSS the editor canvas uses);
 * - the project as JSON (images are already data URLs inside it);
 * - `runtime`: the engine + GSAP + ScrollTrigger bundled as one classic script
 *   (src/export/runtime.ts, built by the editor's `mg-page-runtime` Vite plugin).
 *
 * Nothing is fetched: no modules, no fonts, no CDN.
 */
export function buildExportHtml(project: Project, runtime: string): string {
  const background = cssValue(project.sections[0]?.background ?? '#ffffff');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Web Maker">
<title>${escapeHtml(project.name || 'Untitled')}</title>
<style>
html, body { margin: 0; }
body { background: ${background}; }
</style>
<style id="${PAGE_CSS_ID}">${PAGE_CSS}</style>
</head>
<body>
<noscript>This page plays its scroll animations with JavaScript; please turn it on.</noscript>
<script type="application/json" id="${PROJECT_DATA_ID}">${jsonForScript(project)}</script>
<script>${scriptForHtml(runtime)}</script>
</body>
</html>
`;
}

/**
 * JSON that can sit inside a <script> element: no "</script>", no "<!--". (It is read with
 * JSON.parse, never run as code, so line separators need no escaping.)
 */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** Script text that can't close its own <script> element early. */
function scriptForHtml(js: string): string {
  return js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

/** A color for a CSS declaration: anything that could end the rule or the element is dropped. */
function cssValue(s: string): string {
  return s.replace(/[<>{};]/g, '');
}
