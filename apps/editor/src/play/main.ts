import { createPage, type Page, type PageOptions } from '@mg/engine';
import { migrateProject } from '@mg/schema';

/*
 * The page preview: plays a whole project with the engine's page runtime, exactly as the
 * exported file will (window scroll, no React, no editor code). The editor opens it in an
 * iframe and sends the project with postMessage; Playwright calls window.__mgLoad directly.
 */

export interface LoadOptions extends PageOptions {
  /** Scroll to this section after loading. */
  sectionId?: string;
}

let page: Page | null = null;

function load(raw: unknown, options: LoadOptions = {}): Page {
  page?.destroy();
  window.scrollTo(0, 0);
  const project = migrateProject(raw);
  document.title = project.name;
  page = createPage(document.body, project, options);
  const target = page.sections.find((s) => s.section.id === options.sectionId);
  if (target) window.scrollTo(0, target.element.getBoundingClientRect().top + window.scrollY);
  Object.assign(window, { __mgPage: page });
  return page;
}

window.addEventListener('message', (e: MessageEvent) => {
  if (e.origin !== location.origin || e.data?.type !== 'mg:load') return;
  load(e.data.project, e.data.options);
});

Object.assign(window, { __mgLoad: load });
if (window.parent !== window) {
  // Inside the editor: Esc closes the preview even when the page has focus.
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') window.parent.postMessage({ type: 'mg:close' }, location.origin);
  });
  window.parent.postMessage({ type: 'mg:ready' }, location.origin);
}
