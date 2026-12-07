import type { Element, Project, Section } from '@mg/schema';
import { PAGE_WIDTH, stageHeight } from '@mg/schema';
import { posedBox } from '../../model/behavior';
import type { Box, Rect } from '../../model/geometry';
import { getElements, selectionBounds } from '../../model/sectionOps';
import type { HandleDir } from '../../model/transform';
import { selectSection } from '../../store/actions';
import { currentSection } from '../../store/selectors';
import { useUi } from '../../store/uiStore';
import { FloatingPanel } from '../Panel/FloatingPanel';
import { sectionRectOnSurface, stageRectToSurface } from './canvasGeom';
import { drawnBounds, startResize, startRotate } from './gestures';
import { useCanvasTick } from './useCanvasTick';

const HANDLES: HandleDir[] = [
  { hx: -1, hy: -1 }, { hx: 0, hy: -1 }, { hx: 1, hy: -1 },
  { hx: 1, hy: 0 }, { hx: 1, hy: 1 }, { hx: 0, hy: 1 },
  { hx: -1, hy: 1 }, { hx: -1, hy: 0 },
];
/** Text boxes grow with their text, so they only get width handles. */
const TEXT_HANDLES = HANDLES.filter((h) => h.hy === 0);
const CORNERS = HANDLES.filter((h) => h.hx !== 0 && h.hy !== 0);
const CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
const ROTATE_ZONE = 18;

function cursorFor(dir: HandleDir, rotation: number): string {
  const angle = (Math.atan2(dir.hy, dir.hx) * 180) / Math.PI + rotation;
  return CURSORS[Math.round((((angle % 180) + 180) % 180) / 45) % 4]!;
}

/** Everything drawn over the page in Edit mode. Re-measured on every scroll. */
export function Overlay({ project }: { project: Project }) {
  useCanvasTick();
  const sectionId = useUi((s) => s.sectionId);
  const sectionSelected = useUi((s) => s.sectionSelected);
  const selectedIds = useUi((s) => s.selectedIds);
  const hoveredId = useUi((s) => s.hoveredId);
  const marquee = useUi((s) => s.marquee);
  const drawRect = useUi((s) => s.drawRect);
  const guides = useUi((s) => s.guides);
  const editing = useUi((s) => s.editingTextId);
  const dragging = useUi((s) => s.dragging);

  const poseEdit = useUi((s) => s.poseEdit);

  const section = currentSection(project, sectionId);
  const toSurface = (r: Box | Rect, sid = section?.id): Box | null => {
    const s = sid ? stageRectToSurface(sid, r) : null;
    return s && { ...s, rotation: 'rotation' in r ? r.rotation : 0 };
  };

  const selected = section ? getElements(section, selectedIds) : [];
  // "Set start pose": moving elements are drawn (and edited) in their start pose.
  const posed = new Set(poseEdit ? selected.filter((e) => e.move).map((e) => e.id) : []);
  const drawn = (e: Element): Box => (posed.has(e.id) ? posedBox(e) : e);
  const hoverOwner = hoveredId ? project.sections.find((s) => s.elements.some((e) => e.id === hoveredId)) : undefined;
  const hovered = hoverOwner && !selectedIds.includes(hoveredId!) ? hoverOwner.elements.find((e) => e.id === hoveredId) : undefined;
  const single = selected.length === 1 ? selected[0] : undefined;
  const frameSource: Box | null = single
    ? drawn(single)
    : section && selected.length > 1
      ? { ...(posed.size ? drawnBounds(section, selectedIds, posed)! : selectionBounds(section, selectedIds)!), rotation: 0 }
      : null;
  const frame = frameSource && toSurface(frameSource);
  // Start poses scale uniformly: corners only.
  const handles = posed.size ? CORNERS : single?.type === 'text' ? TEXT_HANDLES : HANDLES;
  const sectionBand = section && sectionSelected ? sectionRectOnSurface(section.id) : null;

  return (
    <div className="overlay">
      {project.sections.map((s) => (
        <SectionChip key={s.id} section={s} active={sectionSelected && s.id === sectionId} />
      ))}
      {sectionBand && <div className="overlay__section" data-testid="section-outline" style={boxStyle({ ...sectionBand, rotation: 0 })} />}
      {hovered && hoverOwner && <Outline box={toSurface(hovered, hoverOwner.id)} className="overlay__hover" />}
      {selected.length > 1 && selected.map((e) => <Outline key={e.id} box={toSurface(drawn(e))} className="overlay__member" />)}
      {selected.filter((e) => posed.has(e.id)).map((e) => (
        <PoseGhost key={`g${e.id}`} end={toSurface(e)} start={toSurface(posedBox(e))} />
      ))}
      {guides && section && <GuideLines section={section} xs={guides.xs} ys={guides.ys} />}
      {frame && section && (
        <div className={`overlay__frame ${posed.size ? 'overlay__frame--pose' : ''}`} data-testid="selection-frame" style={boxStyle(frame)}>
          {posed.size > 0 && (
            <div className="overlay__pose-tag" style={{ transform: `rotate(${-frame.rotation}deg)` }}>
              Start pose
            </div>
          )}
          {!editing &&
            CORNERS.map((dir) => (
              <div
                key={`r${dir.hx}${dir.hy}`}
                className="overlay__rotate"
                data-handle="rotate"
                style={{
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
          {!editing &&
            handles.map((dir) => (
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
          {frameSource && dragging && (
            <div className="overlay__size" style={{ transform: `translateX(-50%) rotate(${-frame.rotation}deg)` }}>
              {Math.round(frameSource.width)} × {Math.round(frameSource.height)}
            </div>
          )}
        </div>
      )}
      {marquee && <Outline box={toSurface(marquee.rect, marquee.sectionId)} className="overlay__marquee" />}
      {drawRect && <Outline box={toSurface(drawRect.rect, drawRect.sectionId)} className="overlay__draw" />}
      {!dragging && !editing && (selected.length > 0 || sectionBand) && section && (
        <FloatingPanel project={project} section={section} anchor={frame ?? sectionBand} />
      )}
    </div>
  );
}

/** The end (normal) pose as a dashed outline, joined to the start pose by a line. */
function PoseGhost({ end, start }: { end: Box | null; start: Box | null }) {
  if (!end || !start) return null;
  const a = { x: end.x + end.width / 2, y: end.y + end.height / 2 };
  const b = { x: start.x + start.width / 2, y: start.y + start.height / 2 };
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return (
    <>
      <div className="overlay__ghost" data-testid="pose-ghost" style={boxStyle(end)} />
      <div className="overlay__pose-line" style={{ left: a.x, top: a.y, width: length, transform: `rotate(${angle}deg)` }} />
    </>
  );
}

function SectionChip({ section, active }: { section: Section; active: boolean }) {
  const band = sectionRectOnSurface(section.id);
  if (!band) return null;
  const screens = section.pin > 0 ? `pinned ${section.pin}` : section.height === 1 ? '1 screen' : `${section.height} screens`;
  // Stays in view while the section's (sticky) frame is on screen.
  const top = Math.min(Math.max(band.y, 0), band.y + band.height - 30) + 8;
  return (
    <button
      className={`section-chip ${active ? 'section-chip--active' : ''}`}
      data-testid="section-chip"
      style={{ left: band.x + 8, top }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => selectSection(section.id)}
    >
      {section.name} <span className="section-chip__meta">· {screens}</span>
    </button>
  );
}

function GuideLines({ section, xs, ys }: { section: Section; xs: number[]; ys: number[] }) {
  const h = stageHeight(section);
  return (
    <>
      {xs.map((x) => {
        const r = stageRectToSurface(section.id, { x, y: 0, width: 0, height: h });
        return r && <div key={`x${x}`} className="overlay__guide overlay__guide--v" style={{ left: r.x, top: r.y, height: r.height }} />;
      })}
      {ys.map((y) => {
        const r = stageRectToSurface(section.id, { x: 0, y, width: PAGE_WIDTH, height: 0 });
        return r && <div key={`y${y}`} className="overlay__guide overlay__guide--h" style={{ left: r.x, top: r.y, width: r.width }} />;
      })}
    </>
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

function Outline({ box, className }: { box: Box | null; className: string }) {
  return box ? <div className={className} style={boxStyle(box)} /> : null;
}
