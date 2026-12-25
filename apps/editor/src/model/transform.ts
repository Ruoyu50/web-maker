import { PHASES, type Element, type Section } from '@mg/schema';
import { keepPoses } from './behavior';
import { center, normalizeAngle, round, rotatePoint, rotateVec, type Box, type Point, type Rect } from './geometry';
import { getElements } from './sectionOps';

/** One of the up to three places of an element: where it stays (home), enters from or leaves to. */
export interface Part {
  id: string;
  phase: 'home' | 'enter' | 'leave';
}

export const samePart = (a: Part, b: Part) => a.id === b.id && a.phase === b.phase;

/** Move some places of some elements by a delta. All their other places stay put on the page. */
export function moveParts(section: Section, parts: readonly Part[], dx: number, dy: number): void {
  if (!dx && !dy) return;
  for (const el of section.elements) {
    const has = (phase: Part['phase']) => parts.some((p) => p.id === el.id && p.phase === phase);
    const home = has('home');
    if (home) {
      keepPoses(el, () => {
        el.x += dx;
        el.y += dy;
      });
    }
    for (const phase of PHASES) {
      const move = el[phase];
      if (!move || !has(phase)) continue;
      move.pose.dx = round(move.pose.dx + dx) || 0;
      move.pose.dy = round(move.pose.dy + dy) || 0;
      if (!home) move.clearWindow = true;
    }
  }
}

/** Scale every element in the selection from one rect to another (axis-aligned). Text keeps its size. */
export function scaleElements(section: Section, ids: readonly string[], from: Rect, to: Rect): void {
  const sx = from.width ? to.width / from.width : 1;
  const sy = from.height ? to.height / from.height : 1;
  for (const el of getElements(section, ids)) {
    const c = center(el);
    const nc = { x: to.x + (c.x - from.x) * sx, y: to.y + (c.y - from.y) * sy };
    const rad = (el.rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    el.width = Math.max(1, Math.round(el.width * (cos * sx + sin * sy)));
    el.height = Math.max(1, Math.round(el.height * (cos * sy + sin * sx)));
    el.x = Math.round(nc.x - el.width / 2);
    el.y = Math.round(nc.y - el.height / 2);
  }
}

/** Rotate the elements around `pivot` by `delta` degrees (positions orbit, rotations add). */
export function rotateElements(section: Section, ids: readonly string[], pivot: Point, delta: number): void {
  for (const el of getElements(section, ids)) {
    const nc = rotatePoint(center(el), pivot, delta);
    keepPoses(el, () => {
      el.x = nc.x - el.width / 2;
      el.y = nc.y - el.height / 2;
    });
    el.rotation = normalizeAngle(el.rotation + delta);
  }
}

/** Replace an element's box. */
export function setBox(el: Element, box: Partial<Box>): void {
  if (box.x !== undefined) el.x = box.x;
  if (box.y !== undefined) el.y = box.y;
  if (box.width !== undefined) el.width = Math.max(1, box.width);
  if (box.height !== undefined) el.height = Math.max(1, box.height);
  if (box.rotation !== undefined) el.rotation = normalizeAngle(box.rotation);
}

/** Handle direction: -1 = left/top edge, 0 = middle, 1 = right/bottom edge. */
export interface HandleDir {
  hx: -1 | 0 | 1;
  hy: -1 | 0 | 1;
}

export interface ResizeOptions {
  keepAspect: boolean;
  fromCenter: boolean;
}

/**
 * Resize a (possibly rotated) box by dragging a handle by a world-space delta.
 * The opposite edge/corner stays fixed (or the center, with fromCenter).
 */
export function resizeBox(start: Box, dir: HandleDir, delta: Point, opts: ResizeOptions): Box {
  const local = rotateVec(delta, -start.rotation);
  const k = opts.fromCenter ? 2 : 1;
  let w = start.width + dir.hx * local.x * k;
  let h = start.height + dir.hy * local.y * k;
  if (opts.keepAspect && start.width > 0 && start.height > 0) {
    const ratio = start.width / start.height;
    if (dir.hx !== 0 && dir.hy !== 0) {
      // Corner: follow whichever axis moved more, relative to its size.
      if (Math.abs(w / start.width) > Math.abs(h / start.height)) h = w / ratio;
      else w = h * ratio;
    } else if (dir.hx !== 0) h = w / ratio;
    else w = h * ratio;
  }
  w = Math.max(1, w);
  h = Math.max(1, h);

  const c = center(start);
  let nc: Point = c;
  if (!opts.fromCenter) {
    // The opposite handle stays put in world space; the new center hangs off it.
    const back = rotateVec({ x: (-dir.hx * start.width) / 2, y: (-dir.hy * start.height) / 2 }, start.rotation);
    const forward = rotateVec({ x: (dir.hx * w) / 2, y: (dir.hy * h) / 2 }, start.rotation);
    nc = { x: c.x + back.x + forward.x, y: c.y + back.y + forward.y };
  }
  return { x: nc.x - w / 2, y: nc.y - h / 2, width: w, height: h, rotation: start.rotation };
}
