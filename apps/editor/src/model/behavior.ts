import { SCREEN_HEIGHT, type Element, type Move, type Section } from '@mg/schema';
import type { Box } from './geometry';

/** Scroll ranges are kept to tenths of a screen. */
export const RANGE_STEP = 0.1;
/** Shortest move, in screens. */
export const MIN_RANGE = 0.2;

export const roundRange = (v: number) => Math.round(v / RANGE_STEP) * RANGE_STEP;
/** Two decimals, and never -0. */
const tidy = (v: number) => Math.round(v * 100) / 100 || 0;

/**
 * A sensible scroll range for a new move.
 * - In a pinned section: the whole pinned stretch (0 → pin).
 * - Otherwise: from when the element's top comes in at the bottom of the window until its
 *   middle is 40% down the window. Never before the top of the page.
 */
export function defaultRange(el: Element, section: Section, sectionStart: number): { from: number; to: number } {
  if (section.pin > 0) return { from: 0, to: section.pin };
  const from = Math.max(-sectionStart, roundRange(el.y / SCREEN_HEIGHT - 1));
  const to = Math.max(from + MIN_RANGE * 2, roundRange((el.y + el.height / 2) / SCREEN_HEIGHT - 0.4));
  return { from: tidy(from), to: tidy(to) };
}

/** A new move starts 200 px lower, so turning it on shows something right away. */
export function defaultMove(el: Element, section: Section, sectionStart: number): Move {
  return {
    start: { dx: 0, dy: 200, scale: 1, rotate: 0, opacity: el.opacity, color: null },
    ...defaultRange(el, section, sectionStart),
  };
}

/**
 * A sensible "Fade out after" point, in screens into the section.
 * - In a pinned section: halfway through the pinned stretch (a caption swap).
 * - Otherwise: when the element's middle reaches the top quarter of the window.
 */
export function defaultFadeOut(el: Element, section: Section, sectionStart: number): number {
  if (section.pin > 0) return tidy(roundRange(section.pin / 2));
  return tidy(Math.max(-sectionStart, roundRange((el.y + el.height / 2) / SCREEN_HEIGHT - 0.25)));
}

/** The element's box in its start pose (center shifted, scaled around the center, rotated). */
export function posedBox(el: Element): Box {
  if (!el.move) return { x: el.x, y: el.y, width: el.width, height: el.height, rotation: el.rotation };
  const s = el.move.start;
  const width = el.width * s.scale;
  const height = el.height * s.scale;
  const cx = el.x + el.width / 2 + s.dx;
  const cy = el.y + el.height / 2 + s.dy;
  return { x: cx - width / 2, y: cy - height / 2, width, height, rotation: el.rotation + s.rotate };
}

/**
 * Set a move's range, keeping it at least MIN_RANGE long and snapping to tenths and to the
 * pinned stretch's ends. `edge` says which end the user is dragging ('both' = the whole bar).
 */
export function setRange(move: Move, section: Section, from: number, to: number, edge: 'from' | 'to' | 'both', minFrom: number): void {
  const snap = (v: number) => {
    if (section.pin > 0) {
      for (const t of [0, section.pin]) if (Math.abs(v - t) < RANGE_STEP * 1.5) return t;
    }
    return roundRange(v);
  };
  if (edge === 'both') {
    const len = move.to - move.from;
    const f = Math.max(minFrom, snap(from));
    move.from = tidy(f);
    move.to = tidy(f + len);
  } else if (edge === 'from') {
    move.from = tidy(Math.max(minFrom, Math.min(snap(from), move.to - MIN_RANGE)));
  } else {
    move.to = tidy(Math.max(snap(to), move.from + MIN_RANGE));
  }
}
