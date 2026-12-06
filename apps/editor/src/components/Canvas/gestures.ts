import { isEffectivelyLocked, type Section } from '@mg/schema';
import { trackPointer } from '../../lib/drag';
import { center, normalizeAngle, rectFromPoints, type Box, type Point } from '../../model/geometry';
import { byId, getElements, normalizeGroups, selectionBounds } from '../../model/sectionOps';
import { moveElements, resizeBox, rotateElements, scaleElements, setBox, type HandleDir } from '../../model/transform';
import { addElement, editSectionGesture, type ShapeKind } from '../../store/actions';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { marqueeHits } from './hitTest';
import { clientToStage } from './viewport';

const DRAG_THRESHOLD = 3;
const ROTATE_SNAP = 15;
const DEFAULT_DRAW = { rect: 100, ellipse: 100, text: { width: 400, height: 80 } };

const doc = () => useDocument.getState();
const ui = () => useUi.getState();

/** Selected ids that may be transformed (not locked themselves or via a parent). */
function movableSelection(section: Section): string[] {
  return getElements(section, ui().selectedIds)
    .filter((e) => !isEffectivelyLocked(section, e))
    .map((e) => e.id);
}

export function startPan(e: PointerEvent | React.PointerEvent) {
  const { panX, panY } = ui();
  const sx = e.clientX;
  const sy = e.clientY;
  trackPointer({
    move: (ev) => ui().set({ panX: panX + ev.clientX - sx, panY: panY + ev.clientY - sy }),
    up: () => {},
  });
}

export function startMove(e: React.PointerEvent, section: Section) {
  const ids = movableSelection(section);
  if (ids.length === 0) return;
  const start = clientToStage(e.clientX, e.clientY);
  let started = false;
  trackPointer({
    move(ev) {
      if (!started) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_THRESHOLD) return;
        started = true;
        doc().beginGesture();
      }
      const p = clientToStage(ev.clientX, ev.clientY);
      let dx = Math.round(p.x - start.x);
      let dy = Math.round(p.y - start.y);
      if (ev.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      editSectionGesture((s) => moveElements(s, ids, dx, dy));
    },
    up() {
      if (started) doc().endGesture();
    },
  });
}

export function startMarquee(e: React.PointerEvent, section: Section, additive: boolean) {
  const base = additive ? ui().selectedIds : [];
  const a = clientToStage(e.clientX, e.clientY);
  trackPointer({
    move(ev) {
      const rect = rectFromPoints(a, clientToStage(ev.clientX, ev.clientY));
      ui().set({ marquee: rect, selectedIds: [...new Set([...base, ...marqueeHits(section, rect)])] });
    },
    up: () => ui().set({ marquee: null }),
  });
}

export function startDraw(e: React.PointerEvent, kind: ShapeKind) {
  const a = clientToStage(e.clientX, e.clientY);
  trackPointer({
    move(ev) {
      let b = clientToStage(ev.clientX, ev.clientY);
      if (ev.shiftKey) {
        const side = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        b = { x: a.x + Math.sign(b.x - a.x || 1) * side, y: a.y + Math.sign(b.y - a.y || 1) * side };
      }
      ui().set({ drawRect: rectFromPoints(a, b) });
    },
    up() {
      const drawn = ui().drawRect;
      ui().set({ drawRect: null });
      const tiny = !drawn || (drawn.width < DRAG_THRESHOLD && drawn.height < DRAG_THRESHOLD);
      const size = kind === 'text' ? DEFAULT_DRAW.text : { width: DEFAULT_DRAW[kind], height: DEFAULT_DRAW[kind] };
      const rect = tiny ? { x: a.x, y: a.y, ...size } : drawn;
      const el = addElement(kind, rect);
      if (el && kind === 'text') ui().set({ editingTextId: el.id });
    },
  });
}

/** Resize from a handle. One non-group element resizes in its own rotated frame; otherwise scale the bounds. */
export function startResize(e: React.PointerEvent, section: Section, dir: HandleDir) {
  const ids = movableSelection(section);
  if (ids.length === 0) return;
  const single = ids.length === 1 ? byId(section).get(ids[0]!) : undefined;
  const local = single && single.type !== 'group';
  const bounds = selectionBounds(section, ids)!;
  const startBox: Box = local
    ? { x: single.x, y: single.y, width: single.width, height: single.height, rotation: single.rotation }
    : { ...bounds, rotation: 0 };
  const start = clientToStage(e.clientX, e.clientY);
  const keepAspectByDefault = single?.type === 'image';
  doc().beginGesture();
  trackPointer({
    move(ev) {
      const p = clientToStage(ev.clientX, ev.clientY);
      const box = resizeBox(startBox, dir, { x: p.x - start.x, y: p.y - start.y }, {
        keepAspect: ev.shiftKey !== keepAspectByDefault,
        fromCenter: ev.altKey,
      });
      const rounded = { ...box, x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
      editSectionGesture((s) => {
        if (local) {
          const el = byId(s).get(single.id);
          if (el) setBox(el, rounded);
          normalizeGroups(s);
        } else {
          scaleElements(s, ids, bounds, rounded);
        }
      });
    },
    up: () => doc().endGesture(),
  });
}

const angleOf = (p: Point, c: Point) => (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI;

/** Rotate around the selection's center. Shift snaps to 15°. */
export function startRotate(e: React.PointerEvent, section: Section) {
  const ids = movableSelection(section);
  if (ids.length === 0) return;
  const single = ids.length === 1 ? byId(section).get(ids[0]!) : undefined;
  const pivot = center(single ?? selectionBounds(section, ids)!);
  const startRotation = single?.rotation ?? 0;
  const a0 = angleOf(clientToStage(e.clientX, e.clientY), pivot);
  doc().beginGesture();
  trackPointer({
    move(ev) {
      let delta = angleOf(clientToStage(ev.clientX, ev.clientY), pivot) - a0;
      if (ev.shiftKey) {
        const target = Math.round((startRotation + delta) / ROTATE_SNAP) * ROTATE_SNAP;
        delta = target - startRotation;
      }
      delta = normalizeAngle(Math.round(delta * 10) / 10);
      editSectionGesture((s) => rotateElements(s, ids, pivot, delta));
    },
    up: () => doc().endGesture(),
  });
}
