import type { Section } from '@mg/schema';
import { trackPointer } from '../../lib/drag';
import { center, intersects, normalizeAngle, rectFromPoints, type Box, type Point } from '../../model/geometry';
import { byId, elementBounds, getElements, selectionBounds } from '../../model/sectionOps';
import { snapBox, snapTargets, snapValue } from '../../model/snap';
import { moveElements, resizeBox, rotateElements, scaleElements, setBox, type HandleDir } from '../../model/transform';
import { addElement, editSectionGesture, moveToSection, type ShapeKind } from '../../store/actions';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { clientToStage, getView, sectionAt, SNAP_PX, stageFrame } from './canvasGeom';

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

/**
 * Drag the selection. Snaps its bounds to the section and other elements (hold Cmd/Ctrl to
 * turn snapping off). Dropped over another section, the elements move into it.
 */
export function startMove(e: React.PointerEvent, section: Section) {
  const ids = ui().selectedIds.filter((id) => section.elements.some((el) => el.id === id));
  if (ids.length === 0) return;
  const start = clientToStage(section.id, e.clientX, e.clientY);
  const bounds = selectionBounds(section, ids)!;
  const targets = snapTargets(section, ids);
  let started = false;
  let over: string | null = section.id;
  trackPointer({
    move(ev) {
      if (!started) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_THRESHOLD) return;
        started = true;
        doc().beginGesture();
        ui().set({ dragging: true });
        liftSection(section.id, true);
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
      editSectionGesture((s) => moveElements(s, ids, rdx, rdy));
      over = sectionAt(ev.clientX, ev.clientY);
      ui().set({ guides: { sectionId: section.id, ...guides } });
    },
    up() {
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
