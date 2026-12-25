import { PHASES, type Element, type Phase, type Pose, type Section } from '@mg/schema';
import { trackPointer } from '../../lib/drag';
import { posedBox, reachable } from '../../model/behavior';
import { aabb, center, intersects, normalizeAngle, rectFromPoints, unionRects, type Box, type Point, type Rect } from '../../model/geometry';
import { byId, elementBounds, getElements, selectionBounds } from '../../model/sectionOps';
import { snapBox, snapTargets, snapValue, type SnapTargets } from '../../model/snap';
import { moveParts, resizeBox, rotateElements, samePart, scaleElements, setBox, type HandleDir, type Part } from '../../model/transform';
import { addElement, editPose, editSectionGesture, moveToSection, selectParts, type ShapeKind } from '../../store/actions';
import { selectedParts, shownIds } from '../../store/selectors';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { clientToStage, dotOnStage, getScroller, getView, sectionAt, SNAP_PX, stageFrame } from './canvasGeom';

const DRAG_THRESHOLD = 3;
const ROTATE_SNAP = 15;

const doc = () => useDocument.getState();
const ui = () => useUi.getState();
const threshold = () => SNAP_PX / (getView()?.layout.scale || 1);

function liveSection(id: string): Section | undefined {
  return doc().project?.sections.find((s) => s.id === id);
}

/** Let the dragged section's content show over its neighbours while it is dragged across them. */
function liftSection(sectionId: string, on: boolean) {
  const node = getView()?.sectionNode(sectionId);
  if (!node) return;
  node.classList.toggle('mg-section--lifted', on);
}

const EDGE = 48;
const MAX_SCROLL_STEP = 22;

/**
 * While the pointer is near (or past) the top or bottom of the page scroller, scroll it and
 * re-run the drag so the dragged thing stays under the pointer. Returns a stop function.
 */
function autoScroll(last: () => PointerEvent | null, apply: () => void): () => void {
  let raf = requestAnimationFrame(function tick() {
    const ev = last();
    const sc = getScroller();
    if (ev && sc) {
      const r = sc.getBoundingClientRect();
      const up = r.top + EDGE - ev.clientY;
      const down = ev.clientY - (r.bottom - EDGE);
      const step = up > 0 ? -Math.min(1, up / EDGE) : down > 0 ? Math.min(1, down / EDGE) : 0;
      if (step) {
        const before = sc.scrollTop;
        sc.scrollTop += step * MAX_SCROLL_STEP;
        if (sc.scrollTop !== before) apply();
      }
    }
    raf = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(raf);
}

/**
 * Press places of elements (`parts`): an element, a ghost, or a path (both its ends).
 * - Without Shift, something unselected is selected at once, alone; something selected keeps the
 *   whole selection, unless the pointer is released without dragging (then `click`, or it alone,
 *   is selected).
 * - With Shift nothing changes until the pointer is released (toggle) or dragged (add).
 * Dragging moves everything selected, as one undo step.
 */
export function startPress(e: React.PointerEvent, section: Section, parts: Part[], click?: Part[]) {
  const had = ui().sectionId === section.id ? selectedParts(section) : [];
  const has = (p: Part) => had.some((q) => samePart(p, q));
  const selected = parts.every(has);
  const add = e.shiftKey;
  if (!add && !selected) selectParts(section.id, parts);
  startMove(e, section, parts, {
    start: () => add && !selected && selectParts(section.id, [...had, ...parts.filter((p) => !has(p))]),
    click() {
      if (!add) return selectParts(section.id, click ?? parts);
      selectParts(section.id, selected ? had.filter((p) => !parts.some((q) => samePart(p, q))) : [...had, ...parts.filter((p) => !has(p))]);
    },
  });
}

/**
 * Drag the selection. Snaps its bounds to the section and other elements (hold Cmd/Ctrl to turn
 * snapping off); Shift, at any time during the drag, keeps it to one axis. Places that aren't
 * selected stay put. Ghosts can go outside the page on every side, but stay within reach.
 *
 * Elements dropped over another section move into it (judged by the pointer when an element was
 * grabbed, else by where the elements are). Dragging an element near the top or bottom edge
 * scrolls the page along.
 */
function startMove(e: React.PointerEvent, section: Section, grabbed: Part[], on: { start(): void; click(): void }) {
  const start = clientToStage(section.id, e.clientX, e.clientY);
  const byElement = grabbed.every((p) => p.phase === 'home');
  let last: PointerEvent | null = null;
  let shift = e.shiftKey;
  let stopScroll = () => {};
  let drag: ReturnType<typeof begin> | null = null;
  let over: string | null = null;

  const begin = () => {
    on.start();
    const parts = selectedParts(section);
    const els = byId(section);
    const homes = parts.filter((p) => p.phase === 'home').map((p) => p.id);
    const ghosts = parts.flatMap(({ id, phase }) => (phase === 'home' ? [] : [{ id, box: aabb(posedBox(els.get(id)!, phase)) }]));
    const bounds = selectionBounds(section, homes) ?? unionRects(ghosts.map((g) => g.box))!;
    doc().beginGesture();
    ui().set({ dragging: true });
    if (homes.length) liftSection(section.id, true);
    if (byElement) stopScroll = autoScroll(() => last, apply);
    return { parts, homes, ghosts, bounds, targets: snapTargets(section, homes), from: byElement ? section.id : sectionUnder(section.id, bounds) };
  };
  const apply = () => {
    if (!drag || !last) return;
    const p = clientToStage(section.id, last.clientX, last.clientY);
    const { dx, dy, guides } = dragOffset(last, shift, p.x - start.x, p.y - start.y, drag.bounds, drag.targets);
    const d = { dx: Math.round(dx), dy: Math.round(dy) };
    for (const { id, box } of drag.ghosts) {
      const r = reachable(box, d.dx, d.dy, section);
      d.dx = r.dx;
      // Together with its element it may go down or up into another section.
      if (!drag.homes.includes(id)) d.dy = r.dy;
    }
    const { parts, homes, bounds } = drag;
    editSectionGesture((s) => moveParts(s, parts, d.dx, d.dy));
    if (homes.length) over = byElement ? sectionAt(last.clientX, last.clientY) : sectionUnder(section.id, { ...bounds, x: bounds.x + d.dx, y: bounds.y + d.dy });
    ui().set({ guides: { sectionId: section.id, ...guides } });
  };
  /** Shift counts from the moment it is pressed or released, without waiting for the pointer. */
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== 'Shift') return;
    shift = ev.type === 'keydown';
    apply();
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  trackPointer({
    move(ev) {
      last = ev;
      shift = ev.shiftKey;
      if (!drag) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_THRESHOLD) return;
        drag = begin();
      }
      apply();
    },
    up() {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      stopScroll();
      if (!drag) return on.click();
      liftSection(section.id, false);
      ui().set({ guides: null, dragging: false });
      if (over && over !== section.id && over !== drag.from) {
        const from = stageFrame(section.id);
        const to = stageFrame(over);
        if (from && to) {
          const { homes, parts } = drag;
          moveToSection(homes, section.id, over, Math.round((from.top - to.top) / from.scale), section);
          selectParts(over, parts.filter((p) => homes.includes(p.id)));
        }
      }
      doc().endGesture();
    },
  });
}

/** The section band that the middle of a stage rect is over. */
function sectionUnder(sectionId: string, r: Rect): string | null {
  const f = stageFrame(sectionId);
  const c = center(r);
  return f && sectionAt(f.left + c.x * f.scale, f.top + c.y * f.scale);
}

/** A drag's offset with Shift (one axis only) and snapping (off with Cmd/Ctrl), and the guides to show. */
function dragOffset(ev: PointerEvent, shift: boolean, dx: number, dy: number, bounds: Rect, targets: SnapTargets) {
  if (shift) {
    if (Math.abs(dx) > Math.abs(dy)) dy = 0;
    else dx = 0;
  }
  const guides = { xs: [] as number[], ys: [] as number[] };
  if (!(ev.metaKey || ev.ctrlKey)) {
    const snap = snapBox({ ...bounds, x: bounds.x + dx, y: bounds.y + dy }, targets, threshold());
    // With Shift the locked axis stays put.
    if (!(shift && dx === 0)) {
      dx += snap.dx;
      guides.xs = snap.xs;
    }
    if (!(shift && dy === 0)) {
      dy += snap.dy;
      guides.ys = snap.ys;
    }
  }
  return { dx, dy, guides };
}

/** Drag one of a ghost's handles: `change` gets the pose as it was and the pointer around its center. */
function startGhostTurn(e: React.PointerEvent, section: Section, el: Element, phase: Phase, change: (ev: PointerEvent, now: Point, before: Point) => Partial<Pose>) {
  const c = center(posedBox(el, phase));
  const at = (ev: { clientX: number; clientY: number }) => {
    const p = clientToStage(section.id, ev.clientX, ev.clientY);
    return { x: p.x - c.x, y: p.y - c.y };
  };
  const before = at(e);
  doc().beginGesture();
  ui().set({ dragging: true });
  trackPointer({
    move: (ev) => editPose((pose) => Object.assign(pose, change(ev, at(ev), before)), true),
    up() {
      ui().set({ dragging: false });
      doc().endGesture();
    },
  });
}

/** A ghost's corners scale it evenly around its center. */
export function startGhostScale(e: React.PointerEvent, section: Section, el: Element, phase: Phase) {
  const { scale } = el[phase]!.pose;
  startGhostTurn(e, section, el, phase, (_ev, now, before) => {
    const factor = Math.hypot(now.x, now.y) / Math.max(1, Math.hypot(before.x, before.y));
    return { scale: Math.round(Math.min(20, Math.max(0.05, scale * factor)) * 100) / 100 };
  });
}

/** Rotate a ghost around its center. Not normalized: a move may turn more than half a revolution. */
export function startGhostRotate(e: React.PointerEvent, section: Section, el: Element, phase: Phase) {
  const { rotate } = el[phase]!.pose;
  const origin = { x: 0, y: 0 };
  startGhostTurn(e, section, el, phase, (ev, now, before) => {
    let delta = normalizeAngle(angleOf(now, origin) - angleOf(before, origin));
    if (ev.shiftKey) delta = Math.round(delta / ROTATE_SNAP) * ROTATE_SNAP;
    return { rotate: Math.round((rotate + delta) * 10) / 10 };
  });
}

/**
 * Rubber-band selection. Whatever it touches counts, wholly inside or not: elements, ghosts on show
 * (they stay on show meanwhile), and the dots of the other elements, which stand for their ghosts.
 * A selection is always within one section: the one the band starts in if it touches anything of it,
 * else the one the selection was in, else the first it touches. A band around nothing leaves the selection as it was; only `click` (released without
 * dragging) clears it. With Shift it adds to the selection.
 */
export function startMarquee(e: React.PointerEvent, sectionId: string, click: () => void) {
  const { selectedIds, ghosts, sectionId: homeId, sectionSelected } = ui();
  const add = e.shiftKey;
  const shown = shownIds(ui());
  const home = homeId ? liveSection(homeId) : undefined;
  const had = home ? selectedParts(home) : [];
  const all = doc().project?.sections.map((s) => s.id) ?? [];
  const order = add && had.length && homeId ? [homeId] : [...new Set([sectionId, ...(had.length && homeId ? [homeId] : []), ...all])];
  const origin = new Map([sectionId, ...order].map((id) => [id, clientToStage(id, e.clientX, e.clientY)]));
  let started = false;

  const hitsIn = (id: string, ev: PointerEvent): Part[] => {
    const rect = rectFromPoints(origin.get(id)!, clientToStage(id, ev.clientX, ev.clientY));
    return (liveSection(id)?.elements ?? []).flatMap((el) => [
      ...(intersects(elementBounds(el), rect) ? [{ id: el.id, phase: 'home' as const }] : []),
      ...PHASES.filter((phase) => {
        const target = el[phase] && (shown.includes(el.id) ? aabb(posedBox(el, phase)) : dotOnStage(id, el, phase));
        return target && intersects(target, rect);
      }).map((phase) => ({ id: el.id, phase })),
    ]);
  };
  trackPointer({
    move(ev) {
      if (!started && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_THRESHOLD) return;
      started = true;
      const rect = rectFromPoints(origin.get(sectionId)!, clientToStage(sectionId, ev.clientX, ev.clientY));
      const found = order.map((id) => ({ id, hits: hitsIn(id, ev) })).find((f) => f.hits.length);
      if (!found) ui().set({ selectedIds, ghosts, sectionId: homeId, sectionSelected });
      else selectParts(found.id, add ? [...had, ...found.hits.filter((p) => !had.some((q) => samePart(p, q)))] : found.hits);
      ui().set({ marquee: { sectionId, rect, shown } });
    },
    up() {
      ui().set({ marquee: null });
      if (!started) click();
    },
  });
}

/** Draw a new shape by dragging (a click makes a default-sized one). Shift keeps it square. */
export function startDraw(e: React.PointerEvent, kind: ShapeKind, sectionId: string) {
  const a = clientToStage(sectionId, e.clientX, e.clientY);
  trackPointer({
    move(ev) {
      let b = clientToStage(sectionId, ev.clientX, ev.clientY);
      if (ev.shiftKey) {
        const side = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        b = { x: a.x + Math.sign(b.x - a.x || 1) * side, y: a.y + Math.sign(b.y - a.y || 1) * side };
      }
      ui().set({ drawRect: { sectionId, rect: rectFromPoints(a, b) } });
    },
    up() {
      const drawn = ui().drawRect?.rect;
      ui().set({ drawRect: null });
      const tiny = !drawn || (drawn.width < DRAG_THRESHOLD && drawn.height < DRAG_THRESHOLD);
      const size = kind === 'text' ? { width: 560, height: 80 } : { width: 200, height: 200 };
      const el = addElement(kind, sectionId, tiny ? { x: a.x, y: a.y, ...size } : drawn);
      if (el && kind === 'text') ui().set({ editingTextId: el.id });
    },
  });
}

/**
 * Resize from a handle. One element resizes in its own rotated frame (snapping its moving
 * edges when it isn't rotated); a multi-selection scales its bounds.
 */
export function startResize(e: React.PointerEvent, section: Section, dir: HandleDir) {
  const ids = ui().selectedIds.filter((id) => section.elements.some((el) => el.id === id));
  if (ids.length === 0) return;
  const single = ids.length === 1 ? byId(section).get(ids[0]!) : undefined;
  const bounds = selectionBounds(section, ids)!;
  const startBox: Box = single
    ? { x: single.x, y: single.y, width: single.width, height: single.height, rotation: single.rotation }
    : { ...bounds, rotation: 0 };
  const start = clientToStage(section.id, e.clientX, e.clientY);
  const keepAspectByDefault = single?.type === 'image';
  const targets = snapTargets(section, ids);
  doc().beginGesture();
  ui().set({ dragging: true });
  trackPointer({
    move(ev) {
      const p = clientToStage(section.id, ev.clientX, ev.clientY);
      const keepAspect = ev.shiftKey !== keepAspectByDefault;
      let box = resizeBox(startBox, dir, { x: p.x - start.x, y: p.y - start.y }, { keepAspect, fromCenter: ev.altKey });
      const guides = { xs: [] as number[], ys: [] as number[] };
      if (!startBox.rotation && !keepAspect && !ev.altKey && !(ev.metaKey || ev.ctrlKey)) {
        box = snapEdges(box, dir, targets, guides);
      }
      const r = { ...box, x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
      editSectionGesture((s) => {
        if (single) {
          const el = byId(s).get(single.id);
          if (el) setBox(el, r);
        } else {
          scaleElements(s, ids, bounds, r);
        }
      });
      ui().set({ guides: { sectionId: section.id, ...guides } });
    },
    up: () => {
      ui().set({ guides: null, dragging: false });
      doc().endGesture();
    },
  });
}

function snapEdges(box: Box, dir: HandleDir, targets: { xs: number[]; ys: number[] }, guides: { xs: number[]; ys: number[] }): Box {
  const t = threshold();
  const out = { ...box };
  if (dir.hx === 1) {
    const s = snapValue(out.x + out.width, targets.xs, t);
    out.width = s.value - out.x;
    guides.xs.push(...s.lines);
  } else if (dir.hx === -1) {
    const s = snapValue(out.x, targets.xs, t);
    out.width += out.x - s.value;
    out.x = s.value;
    guides.xs.push(...s.lines);
  }
  if (dir.hy === 1) {
    const s = snapValue(out.y + out.height, targets.ys, t);
    out.height = s.value - out.y;
    guides.ys.push(...s.lines);
  } else if (dir.hy === -1) {
    const s = snapValue(out.y, targets.ys, t);
    out.height += out.y - s.value;
    out.y = s.value;
    guides.ys.push(...s.lines);
  }
  return out;
}

const angleOf = (p: Point, c: Point) => (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI;

/** Rotate around the selection's center. Shift snaps to 15°. */
export function startRotate(e: React.PointerEvent, section: Section) {
  const ids = ui().selectedIds;
  const els = getElements(section, ids);
  if (els.length === 0) return;
  const single = els.length === 1 ? els[0] : undefined;
  const pivot = center(single ?? selectionBounds(section, ids)!);
  const startRotation = single?.rotation ?? 0;
  const a0 = angleOf(clientToStage(section.id, e.clientX, e.clientY), pivot);
  doc().beginGesture();
  ui().set({ dragging: true });
  trackPointer({
    move(ev) {
      let delta = angleOf(clientToStage(section.id, ev.clientX, ev.clientY), pivot) - a0;
      if (ev.shiftKey) {
        const target = Math.round((startRotation + delta) / ROTATE_SNAP) * ROTATE_SNAP;
        delta = target - startRotation;
      }
      delta = normalizeAngle(Math.round(delta * 10) / 10);
      editSectionGesture((s) => rotateElements(s, ids, pivot, delta));
    },
    up: () => {
      ui().set({ dragging: false });
      doc().endGesture();
    },
  });
}
