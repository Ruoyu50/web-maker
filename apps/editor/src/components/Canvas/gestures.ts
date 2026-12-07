import type { Section } from '@mg/schema';
import { trackPointer } from '../../lib/drag';
import { posedBox } from '../../model/behavior';
import { aabb, center, intersects, normalizeAngle, rectFromPoints, unionRects, type Box, type Point, type Rect } from '../../model/geometry';
import { byId, elementBounds, getElements, selectionBounds } from '../../model/sectionOps';
import { snapBox, snapTargets, snapValue } from '../../model/snap';
import { moveElements, resizeBox, rotateElements, scaleElements, setBox, type HandleDir } from '../../model/transform';
import { addElement, editSectionGesture, moveToSection, type ShapeKind } from '../../store/actions';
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

/** Elements of `ids` that are being edited in their start pose ("Set start pose" is on). */
export function posedIds(section: Section, ids: readonly string[]): Set<string> {
  if (!ui().poseEdit) return new Set();
  return new Set(getElements(section, ids).filter((el) => el.move).map((el) => el.id));
}

/** Bounds of the selection as drawn (start pose for posed elements). */
export function drawnBounds(section: Section, ids: readonly string[], posed: Set<string>): Rect | null {
  return unionRects(getElements(section, ids).map((el) => (posed.has(el.id) ? aabb(posedBox(el)) : elementBounds(el))));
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
 * or bottom edge the page scrolls along. With "Set start pose" on, moving elements move their
 * start pose instead.
 */
export function startMove(e: React.PointerEvent, section: Section) {
  const ids = ui().selectedIds.filter((id) => section.elements.some((el) => el.id === id));
  if (ids.length === 0) return;
  const posed = posedIds(section, ids);
  const start = clientToStage(section.id, e.clientX, e.clientY);
  const bounds = drawnBounds(section, ids, posed)!;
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
      let dx = p.x - start.x;
      let dy = p.y - start.y;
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
      const rdx = Math.round(dx);
      const rdy = Math.round(dy);
      editSectionGesture((s) => {
        moveElements(s, ids.filter((id) => !posed.has(id)), rdx, rdy);
        for (const el of s.elements) {
          if (!posed.has(el.id) || !el.move) continue;
          el.move.start.dx += rdx;
          el.move.start.dy += rdy;
        }
      });
      // Only whole elements change sections; a start pose stays with its element.
      over = posed.size ? section.id : sectionAt(ev.clientX, ev.clientY);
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
          moveToSection(ids, section.id, over, Math.round((from.top - to.top) / from.scale));
          ui().set({ sectionId: over });
        }
      }
      doc().endGesture();
    },
  };
  trackPointer(handlers);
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
  const posed = posedIds(section, ids);
  if (posed.size) return startPoseScale(e, section, ids, posed);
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

/** Start pose: corner handles scale uniformly around the selection's center. */
function startPoseScale(e: React.PointerEvent, section: Section, ids: string[], posed: Set<string>) {
  const pivot = center(drawnBounds(section, ids, posed)!);
  const start = clientToStage(section.id, e.clientX, e.clientY);
  const d0 = Math.max(1, Math.hypot(start.x - pivot.x, start.y - pivot.y));
  const base = new Map(getElements(section, ids).map((el) => [el.id, el.move?.start.scale ?? 1]));
  doc().beginGesture();
  ui().set({ dragging: true });
  trackPointer({
    move(ev) {
      const p = clientToStage(section.id, ev.clientX, ev.clientY);
      const factor = Math.hypot(p.x - pivot.x, p.y - pivot.y) / d0;
      editSectionGesture((s) => {
        for (const el of s.elements) {
          if (posed.has(el.id) && el.move) {
            el.move.start.scale = Math.round(Math.min(20, Math.max(0.05, base.get(el.id)! * factor)) * 100) / 100;
          }
        }
      });
    },
    up: () => {
      ui().set({ dragging: false });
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

/** Start pose: rotation is added to each element's start pose (each turns about its own center). */
function startPoseRotate(e: React.PointerEvent, section: Section, ids: string[], posed: Set<string>) {
  const pivot = center(drawnBounds(section, ids, posed)!);
  const a0 = angleOf(clientToStage(section.id, e.clientX, e.clientY), pivot);
  const base = new Map(getElements(section, ids).map((el) => [el.id, el.move?.start.rotate ?? 0]));
  doc().beginGesture();
  ui().set({ dragging: true });
  trackPointer({
    move(ev) {
      let delta = angleOf(clientToStage(section.id, ev.clientX, ev.clientY), pivot) - a0;
      if (ev.shiftKey) delta = Math.round(delta / ROTATE_SNAP) * ROTATE_SNAP;
      editSectionGesture((s) => {
        for (const el of s.elements) {
          // Not normalized: a start pose may turn more than half a revolution.
          if (posed.has(el.id) && el.move) el.move.start.rotate = Math.round((base.get(el.id)! + delta) * 10) / 10;
        }
      });
    },
    up: () => {
      ui().set({ dragging: false });
      doc().endGesture();
    },
  });
}

/** Rotate around the selection's center. Shift snaps to 15°. */
export function startRotate(e: React.PointerEvent, section: Section) {
  const ids = ui().selectedIds;
  const els = getElements(section, ids);
  if (els.length === 0) return;
  const posed = posedIds(section, ids);
  if (posed.size) return startPoseRotate(e, section, ids, posed);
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
