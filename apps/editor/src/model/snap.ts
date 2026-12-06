import { PAGE_WIDTH, SCREEN_HEIGHT, stageHeight, type Section } from '@mg/schema';
import type { Rect } from './geometry';
import { elementBounds } from './sectionOps';

/** Lines an edge or center can snap to, in stage pixels. */
export interface SnapTargets {
  xs: number[];
  ys: number[];
}

export interface SnapResult {
  dx: number;
  dy: number;
  /** Lines that matched, for drawing guides. */
  xs: number[];
  ys: number[];
}

/**
 * Section edges and center (and each screen boundary of a tall section),
 * plus the edges and centers of every other element.
 */
export function snapTargets(section: Section, excludeIds: readonly string[]): SnapTargets {
  const h = stageHeight(section);
  const xs = [0, PAGE_WIDTH / 2, PAGE_WIDTH];
  const ys = [0, h / 2, h];
  for (let y = SCREEN_HEIGHT; y < h; y += SCREEN_HEIGHT) ys.push(y, y - SCREEN_HEIGHT / 2);
  if (section.height > 1) ys.push(h - SCREEN_HEIGHT / 2);
  const skip = new Set(excludeIds);
  for (const el of section.elements) {
    if (skip.has(el.id)) continue;
    const b = elementBounds(el);
    xs.push(b.x, b.x + b.width / 2, b.x + b.width);
    ys.push(b.y, b.y + b.height / 2, b.y + b.height);
  }
  return { xs, ys };
}

/** Closest match of any of `values` to any target within `threshold`: the offset and the line. */
function best(values: number[], targets: number[], threshold: number): { delta: number; lines: number[] } {
  let delta = Infinity;
  for (const v of values) {
    for (const t of targets) {
      const d = t - v;
      if (Math.abs(d) < Math.abs(delta) && Math.abs(d) <= threshold) delta = d;
    }
  }
  if (!Number.isFinite(delta)) return { delta: 0, lines: [] };
  // Every line that lines up after the shift (e.g. left edge and center both match).
  const lines = targets.filter((t) => values.some((v) => Math.abs(v + delta - t) < 0.5));
  return { delta, lines: [...new Set(lines)] };
}

/** Snap a moving box: its left/center/right and top/middle/bottom. */
export function snapBox(box: Rect, targets: SnapTargets, threshold: number): SnapResult {
  const x = best([box.x, box.x + box.width / 2, box.x + box.width], targets.xs, threshold);
  const y = best([box.y, box.y + box.height / 2, box.y + box.height], targets.ys, threshold);
  return { dx: x.delta, dy: y.delta, xs: x.lines, ys: y.lines };
}

/** Snap one coordinate (a dragged edge). */
export function snapValue(value: number, targets: number[], threshold: number): { value: number; lines: number[] } {
  const r = best([value], targets, threshold);
  return { value: value + r.delta, lines: r.lines };
}
