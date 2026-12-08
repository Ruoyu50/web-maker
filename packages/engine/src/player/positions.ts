import { stageHeight, stageScreens, type Element, type SectionSizing } from '@mg/schema';
import type { PageLayout } from '../render/layout';

/** An appear starts when the element's top crosses this fraction of the window height. */
export const APPEAR_LINE = 0.9;

/** Top (or center) of an element's normal pose inside its section's frame, CSS px. */
export function elementInFrame(section: SectionSizing, el: Pick<Element, 'y' | 'height'>, layout: PageLayout, at: 'top' | 'center'): number {
  const frameH = stageScreens(section) * layout.screen;
  const stageTop = (frameH - stageHeight(section) * layout.scale) / 2;
  return stageTop + (el.y + (at === 'center' ? el.height / 2 : 0)) * layout.scale;
}

/**
 * Where an element's Appear plays: the scroll position, in screens into its section (the same
 * measure as a move's `from` / `to`), at which its top crosses APPEAR_LINE. Negative = it is
 * already in view when the section's top reaches the top of the window.
 */
export function appearPoint(section: SectionSizing, el: Pick<Element, 'y' | 'height'>, layout: PageLayout): number {
  return elementInFrame(section, el, layout, 'top') / layout.screen - APPEAR_LINE;
}
