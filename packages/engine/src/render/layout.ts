import { PAGE_WIDTH, SCREEN_HEIGHT } from '@mg/schema';

/**
 * How the design maps onto a viewport.
 * - One screen of the page is exactly one viewport height (`screen`, CSS px), so section
 *   heights and scroll distances are whole multiples of the viewport.
 * - Each section's stage (PAGE_WIDTH × height·SCREEN_HEIGHT design px) is scaled to fit one
 *   screen ("contain") and centered; the section's background fills the full width.
 */
export interface PageLayout {
  /** CSS px per design px. */
  scale: number;
  /** CSS px of one screen (the viewport height). */
  screen: number;
}

export function computeLayout(viewportWidth: number, viewportHeight: number): PageLayout {
  const w = Math.max(1, viewportWidth);
  const h = Math.max(1, viewportHeight);
  return { scale: Math.min(w / PAGE_WIDTH, h / SCREEN_HEIGHT), screen: h };
}

/** id of the <style> holding PAGE_CSS (the exported page ships it already in place). */
export const PAGE_CSS_ID = 'mg-page-css';
const STYLE_ID = PAGE_CSS_ID;

/** The page's CSS. Shared by the editor canvas and the exported page. */
export const PAGE_CSS = `
.mg-page { position: relative; --mg-vh: 100vh; --mg-s: 1; }
.mg-section { position: relative; width: 100%; }
.mg-frame { position: relative; width: 100%; overflow: hidden; }
.mg-frame--pinned { position: sticky; top: 0; }
.mg-stage { position: absolute; left: 50%; top: 50%; width: ${PAGE_WIDTH}px;
  transform: translate(-50%, -50%) scale(var(--mg-s)); }
.mg-el { position: absolute; box-sizing: border-box; transform-origin: 50% 50%; }
.mg-el--text { white-space: pre-wrap; overflow-wrap: break-word; }
.mg-el--image { overflow: hidden; }
.mg-el--image img { display: block; width: 100%; height: 100%; pointer-events: none; user-select: none; }
`;

/** Add the page CSS to a document once. */
export function injectPageCss(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = PAGE_CSS;
  doc.head.appendChild(style);
}
