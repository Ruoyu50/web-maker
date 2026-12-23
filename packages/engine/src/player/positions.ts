import { PAGE_WIDTH, stageHeight, stageScreens, type Element, type Move, type SectionSizing } from '@mg/schema';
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

/**
 * The page (1440 × 900 design px) is centered in the window, which is usually a bit wider or
 * taller; the section's background fills the rest. A pose just outside the page would show up
 * there. This is the extra offset (design px) that keeps a pose lying entirely outside the page
 * outside the window too.
 */
export function windowShift(section: SectionSizing, el: Element, move: Move, layout: PageLayout, windowWidth: number): { x: number; y: number } {
  const none = { x: 0, y: 0 };
  if (!move.clearWindow) return none;
  const { dx, dy, scale, rotate } = move.pose;
  const angle = ((el.rotation + rotate) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const halfW = ((el.width * cos + el.height * sin) * scale) / 2;
  const halfH = ((el.width * sin + el.height * cos) * scale) / 2;
  const cx = el.x + el.width / 2 + dx;
  const cy = el.y + el.height / 2 + dy;
  const height = stageHeight(section);
  const sideX = Math.max(0, windowWidth / layout.scale - PAGE_WIDTH) / 2;
  const sideY = Math.max(0, (stageScreens(section) * layout.screen) / layout.scale - height) / 2;
  // Half a pixel of slack: poses are stored rounded.
  const outside = (c: number, half: number, size: number) => (c + half <= 0.5 ? -1 : c - half >= size - 0.5 ? 1 : 0);
  return { x: outside(cx, halfW, PAGE_WIDTH) * sideX || 0, y: outside(cy, halfH, height) * sideY || 0 };
}
