import type { PlaybackTemplate, StageSize } from '@mg/schema';

/** The templates the page runtime plays. Later ones map to their closest neighbour for now. */
export type PageTemplate = 'auto' | 'click' | 'scrollPinned' | 'scrollTrigger';

export function pageTemplate(t: PlaybackTemplate): PageTemplate {
  if (t === 'horizontal') return 'scrollPinned';
  if (t === 'stepper') return 'click';
  return t;
}

/**
 * Stage scale for a viewport. Screen-filling templates fit the whole stage in the viewport
 * ("contain"); scrollTrigger flows like a normal page, so it fits the width and never upscales.
 */
export function stageScale(stage: StageSize, template: PageTemplate, vw: number, vh: number): number {
  if (template === 'scrollTrigger') return Math.min(vw / stage.width, 1);
  return Math.min(vw / stage.width, vh / stage.height);
}

/**
 * A viewport line ("80%", "center", "top", "120px") as a fraction of the viewport height,
 * from the second word of a ScrollTrigger-style start ("top 80%").
 */
export function viewportFraction(line: string, vh: number): number {
  if (line === 'top') return 0;
  if (line === 'center') return 0.5;
  if (line === 'bottom') return 1;
  const n = parseFloat(line);
  if (Number.isNaN(n)) return 0.8;
  return line.endsWith('px') ? n / vh : n / 100;
}

const CSS = `
.mg-page{position:relative;width:100%}
.mg-section{position:relative;width:100%}
.mg-frame{position:relative;width:100%;height:100vh;overflow:hidden;display:flex;align-items:center;justify-content:center}
.mg-section[data-template="scrollTrigger"] .mg-frame{height:auto}
.mg-fit{position:relative;flex:none;overflow:hidden}
.mg-scale{position:absolute;left:0;top:0;transform-origin:0 0}
.mg-frame[data-more-steps="true"]{cursor:pointer}
`;

export function injectPageCss(doc: Document): void {
  if (doc.getElementById('mg-page-css')) return;
  const style = doc.createElement('style');
  style.id = 'mg-page-css';
  style.textContent = CSS;
  doc.head.appendChild(style);
}
