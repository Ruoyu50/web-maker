import { isEffectivelyLocked, type Section } from '@mg/schema';
import type { Box, Rect } from '../../model/geometry';
import { getElements, selectionBounds } from '../../model/sectionOps';
import type { HandleDir } from '../../model/transform';
import { useUi } from '../../store/uiStore';
import { startResize, startRotate } from './gestures';

const HANDLES: HandleDir[] = [
  { hx: -1, hy: -1 }, { hx: 0, hy: -1 }, { hx: 1, hy: -1 },
  { hx: 1, hy: 0 }, { hx: 1, hy: 1 }, { hx: 0, hy: 1 },
  { hx: -1, hy: 1 }, { hx: -1, hy: 0 },
];
const CORNERS = HANDLES.filter((h) => h.hx !== 0 && h.hy !== 0);
const CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
/** Size (px) of the rotate hot-zone outside each corner. */
const ROTATE_ZONE = 18;

/** Resize cursor that follows the frame's rotation. */
function cursorFor(dir: HandleDir, rotation: number): string {
  const angle = (Math.atan2(dir.hy, dir.hx) * 180) / Math.PI + rotation;
  const index = Math.round((((angle % 180) + 180) % 180) / 45) % 4;
  return CURSORS[index]!;
}

/** Screen-space overlay: hover outline, selection frame and handles, marquee, draw preview. */
export function SelectionOverlay({ section }: { section: Section }) {
  const zoom = useUi((s) => s.zoom);
  const panX = useUi((s) => s.panX);
  const panY = useUi((s) => s.panY);
  const selectedIds = useUi((s) => s.selectedIds);
  const hoveredId = useUi((s) => s.hoveredId);
  const marquee = useUi((s) => s.marquee);
  const drawRect = useUi((s) => s.drawRect);
  const editing = useUi((s) => s.editingTextId);

  const toScreen = (b: Box | Rect): Box => ({
    x: b.x * zoom + panX,
    y: b.y * zoom + panY,
    width: b.width * zoom,
    height: b.height * zoom,
    rotation: 'rotation' in b ? b.rotation : 0,
  });

  const selected = getElements(section, selectedIds);
  const hovered = hoveredId && !selectedIds.includes(hoveredId) ? getElements(section, [hoveredId])[0] : undefined;
  const single = selected.length === 1 ? selected[0] : undefined;
  const frameSource: Box | null = single
    ? single
    : selected.length > 1
      ? { ...selectionBounds(section, selectedIds)!, rotation: 0 }
      : null;
  const frame = frameSource && toScreen(frameSource);
  const editable = selected.length > 0 && selected.every((e) => !isEffectivelyLocked(section, e)) && !editing;

  return (
    <div className="overlay">
      {hovered && <Outline box={toScreen(hovered)} className="overlay__hover" />}
      {selected.length > 1 && selected.map((e) => <Outline key={e.id} box={toScreen(e)} className="overlay__member" />)}
      {frame && (
        <div className="overlay__frame" data-testid="selection-frame" style={boxStyle(frame)}>
          {editable &&
            CORNERS.map((dir) => (
              <div
                key={`r${dir.hx}${dir.hy}`}
                className="overlay__rotate"
                data-handle="rotate"
                style={{
                  // A square just outside the corner, so it never covers the shape itself.
                  left: `${((dir.hx + 1) / 2) * 100}%`,
                  top: `${((dir.hy + 1) / 2) * 100}%`,
                  marginLeft: dir.hx < 0 ? -ROTATE_ZONE : 0,
                  marginTop: dir.hy < 0 ? -ROTATE_ZONE : 0,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  startRotate(e, section);
                }}
              />
            ))}
          {editable &&
            HANDLES.map((dir) => (
              <div
                key={`h${dir.hx}${dir.hy}`}
                className={`overlay__handle ${dir.hx && dir.hy ? 'overlay__handle--corner' : 'overlay__handle--edge'}`}
                data-handle={`${dir.hx},${dir.hy}`}
                style={{
                  left: `${((dir.hx + 1) / 2) * 100}%`,
                  top: `${((dir.hy + 1) / 2) * 100}%`,
                  cursor: cursorFor(dir, frame.rotation),
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  startResize(e, section, dir);
                }}
              />
            ))}
          {frameSource && (
            <div className="overlay__size" style={{ transform: `translateX(-50%) rotate(${-frame.rotation}deg)` }}>
              {Math.round(frameSource.width)} × {Math.round(frameSource.height)}
            </div>
          )}
        </div>
      )}
      {marquee && <Outline box={toScreen(marquee)} className="overlay__marquee" />}
      {drawRect && <Outline box={toScreen(drawRect)} className="overlay__draw" />}
    </div>
  );
}

function boxStyle(b: Box): React.CSSProperties {
  return {
    left: b.x,
    top: b.y,
    width: b.width,
    height: b.height,
    transform: b.rotation ? `rotate(${b.rotation}deg)` : undefined,
  };
}

function Outline({ box, className }: { box: Box; className: string }) {
  return <div className={className} style={boxStyle(box)} />;
}
