import type { Element, Section } from '@mg/schema';
import { center, normalizeAngle, rotatePoint, rotateVec, type Box, type Point, type Rect } from './geometry';
import { byId, leavesOf, normalizeGroups, withDescendants } from './sectionOps';

/** Move the elements (and descendants) by a delta. */
export function moveElements(section: Section, ids: readonly string[], dx: number, dy: number): void {
  for (const el of withDescendants(section, ids)) {
    el.x += dx;
    el.y += dy;
  }
  normalizeGroups(section);
}

/**
 * Scale every leaf in the selection from one rect to another (axis-aligned).
 * Used for multi-selection and group resize. Text keeps its font size.
 */
export function scaleElements(section: Section, ids: readonly string[], from: Rect, to: Rect): void {
  const sx = from.width ? to.width / from.width : 1;
  const sy = from.height ? to.height / from.height : 1;
  for (const el of leavesOf(section, ids)) {
    const c = center(el);
    const nc = { x: to.x + (c.x - from.x) * sx, y: to.y + (c.y - from.y) * sy };
    // For rotated children scale along their own axes as best we can.
    const rad = (el.rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const w = el.width * (cos * sx + sin * sy);
    const h = el.height * (cos * sy + sin * sx);
    el.width = Math.max(1, w);
    el.height = Math.max(1, h);
    el.x = nc.x - el.width / 2;
    el.y = nc.y - el.height / 2;
  }
  normalizeGroups(section);
}

/** Rotate the elements around `pivot` by `delta` degrees (positions orbit, rotations add). */
export function rotateElements(section: Section, ids: readonly string[], pivot: Point, delta: number): void {
  for (const el of leavesOf(section, ids)) {
    const nc = rotatePoint(center(el), pivot, delta);
    el.x = nc.x - el.width / 2;
    el.y = nc.y - el.height / 2;
    el.rotation = normalizeAngle(el.rotation + delta);
  }
  normalizeGroups(section);
}

/** Replace one non-group element's box. */
export function setBox(el: Element, box: Partial<Box>): void {
  if (box.x !== undefined) el.x = box.x;
  if (box.y !== undefined) el.y = box.y;
  if (box.width !== undefined) el.width = Math.max(1, box.width);
  if (box.height !== undefined) el.height = Math.max(1, box.height);
  if (box.rotation !== undefined) el.rotation = normalizeAngle(box.rotation);
}

/**
 * Set a geometry field on one element the way the inspector expects:
 * groups move/scale/rotate their children; others just change.
 */
export function setElementGeometry(
  section: Section,
  id: string,
  field: 'x' | 'y' | 'width' | 'height' | 'rotation',
  value: number,
): void {
  const el = byId(section).get(id);
  if (!el) return;
  if (el.type !== 'group') {
    setBox(el, { [field]: value });
    normalizeGroups(section);
    return;
  }
  if (field === 'x') moveElements(section, [id], value - el.x, 0);
  else if (field === 'y') moveElements(section, [id], 0, value - el.y);
  else if (field === 'rotation') rotateElements(section, [id], center(el), value - el.rotation);
  else {
    const to = { x: el.x, y: el.y, width: el.width, height: el.height, [field]: Math.max(1, value) };
    scaleElements(section, [id], { x: el.x, y: el.y, width: el.width, height: el.height }, to);
  }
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
    // On an axis with no handle direction (0) both offsets vanish, so that axis stays centered.
    const back = rotateVec({ x: (-dir.hx * start.width) / 2, y: (-dir.hy * start.height) / 2 }, start.rotation);
    const forward = rotateVec({ x: (dir.hx * w) / 2, y: (dir.hy * h) / 2 }, start.rotation);
    nc = { x: c.x + back.x + forward.x, y: c.y + back.y + forward.y };
  }
  return { x: nc.x - w / 2, y: nc.y - h / 2, width: w, height: h, rotation: start.rotation };
}
