import type { Element, Phase, Pose, Section } from '@mg/schema';
import { trackPointer } from '../../lib/drag';
import { posedBox, reachable } from '../../model/behavior';
import { aabb, center, intersects, normalizeAngle, rectFromPoints, type Box, type Point, type Rect } from '../../model/geometry';
import { byId, elementBounds, getElements, selectionBounds } from '../../model/sectionOps';
import { snapBox, snapTargets, snapValue, type SnapTargets } from '../../model/snap';
import { moveElements, resizeBox, rotateElements, scaleElements, setBox, type HandleDir } from '../../model/transform';
import { addElement, editPose, editSectionGesture, moveToSection, type ShapeKind } from '../../store/actions';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { clientToStage, getScroller, getView, sectionAt, SNAP_PX, stageFrame } from './canvasGeom';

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
function autoScroll(last: () => PointerEvent | null, apply: (ev: PointerEvent) => void): () => void {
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
        if (sc.scrollTop !== before) apply(ev);
      }
    }
    raf = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(raf);
}

/**
 * Drag the selection. Snaps its bounds to the section and other elements (hold Cmd/Ctrl to
 * turn snapping off). Dropped over another section, the elements move into it. Near the top
 * or bottom edge the page scrolls along. Where they enter from and leave to stays put.
 */
export function startMove(e: React.PointerEvent, section: Section) {
  const ids = ui().selectedIds.filter((id) => section.elements.some((el) => el.id === id));
  if (ids.length === 0) return;
  const start = clientToStage(section.id, e.clientX, e.clientY);
  const bounds = selectionBounds(section, ids)!;
  const targets = snapTargets(section, ids);
  let started = false;
  let over: string | null = section.id;
  let lastEv: PointerEvent | null = null;
  let stopScroll = () => {};
  const handlers = {
    move(ev: PointerEvent) {
      lastEv = ev;
      if (!started) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_THRESHOLD) return;
        started = true;
        doc().beginGesture();
        ui().set({ dragging: true });
        liftSection(section.id, true);
        stopScroll = autoScroll(() => lastEv, (last) => handlers.move(last));
      }
      const p = clientToStage(section.id, ev.clientX, ev.clientY);
      const { dx, dy, guides } = dragOffset(ev, p.x - start.x, p.y - start.y, bounds, targets);
      editSectionGesture((s) => moveElements(s, ids, Math.round(dx), Math.round(dy)));
      over = sectionAt(ev.clientX, ev.clientY);
      ui().set({ guides: { sectionId: section.id, ...guides } });
    },
    up() {
      stopScroll();
      liftSection(section.id, false);
      ui().set({ guides: null, dragging: false });
      if (!started) return;
      if (over && over !== section.id) {
        const from = stageFrame(section.id);
        const to = stageFrame(over);
        if (from && to) {
          moveToSection(ids, section.id, over, Math.round((from.top - to.top) / from.scale), section);
          ui().set({ sectionId: over });
        }
      }
      doc().endGesture();
    },
  };
  trackPointer(handlers);
}

/** A drag's offset with Shift (one axis only) and snapping (off with Cmd/Ctrl), and the guides to show. */
function dragOffset(ev: PointerEvent, dx: number, dy: number, bounds: Rect, targets: SnapTargets) {
  if (ev.shiftKey) {
    if (Math.abs(dx) > Math.abs(dy)) dy = 0;
    else dx = 0;
  }
  const guides = { xs: [] as number[], ys: [] as number[] };
  if (!(ev.metaKey || ev.ctrlKey)) {
    const snap = snapBox({ ...bounds, x: bounds.x + dx, y: bounds.y + dy }, targets, threshold());
    // With Shift the locked axis stays put.
    if (!(ev.shiftKey && dx === 0)) {
      dx += snap.dx;
      guides.xs = snap.xs;
    }
    if (!(ev.shiftKey && dy === 0)) {
      dy += snap.dy;
      guides.ys = snap.ys;
    }
  }
  return { dx, dy, guides };
}

/**
 * Select an element's Enter or Leave ghost and drag it. Only that pose changes. It snaps like an
 * element does (also to the element's own place), can go outside the page on every side, and
 * always stays within reach. `click` runs if the pointer is released without dragging.
 */
export function startGhostMove(e: React.PointerEvent, section: Section, el: Element, phase: Phase, click?: () => void) {
  ui().select([el.id], section.id);
  ui().set({ ghost: phase });
  const pose = el[phase]!.pose;
  const start = clientToStage(section.id, e.clientX, e.clientY);
  const bounds = aabb(posedBox(el, phase));
  const targets = snapTargets(section, []);
  let started = false;
  trackPointer({
    move(ev) {
      if (!started) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_THRESHOLD) return;
        started = true;
        doc().beginGesture();
        ui().set({ dragging: true });
      }
      const p = clientToStage(section.id, ev.clientX, ev.clientY);
      const { dx, dy, guides } = dragOffset(ev, p.x - start.x, p.y - start.y, bounds, targets);
      const d = reachable(bounds, Math.round(dx), Math.round(dy), section);
      editPose(phase, (next) => Object.assign(next, { dx: pose.dx + d.dx, dy: pose.dy + d.dy }), true);
      ui().set({ guides: { sectionId: section.id, ...guides } });
    },
    up() {
      if (!started) return click?.();
      ui().set({ guides: null, dragging: false });
      doc().endGesture();
    },
  });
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
    move: (ev) => editPose(phase, (pose) => Object.assign(pose, change(ev, at(ev), before)), true),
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

/** Rubber-band selection inside one section. */
export function startMarquee(e: React.PointerEvent, sectionId: string, additive: boolean) {
  const base = additive ? ui().selectedIds : [];
  const a = clientToStage(sectionId, e.clientX, e.clientY);
  trackPointer({
    move(ev) {
      const section = liveSection(sectionId);
      if (!section) return;
      const rect = rectFromPoints(a, clientToStage(sectionId, ev.clientX, ev.clientY));
      if (rect.width < DRAG_THRESHOLD && rect.height < DRAG_THRESHOLD) return;
      const hits = section.elements.filter((el) => intersects(elementBounds(el), rect)).map((el) => el.id);
      ui().set({ marquee: { sectionId, rect }, selectedIds: [...new Set([...base, ...hits])], sectionSelected: false });
    },
    up: () => ui().set({ marquee: null }),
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
