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
import { getScroller, sectionRectOnSurface, stageRectToSurface } from './canvasGeom';
import { drawnBounds, startMove, startResize, startRotate } from './gestures';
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
      {section && <MotionPaths section={section} movers={selected.filter((e) => e.move)} posed={posed} toSurface={toSurface} />}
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

/**
 * Motion paths of the selected moving elements, like After Effects: the start pose, a dashed
 * line and an arrowhead pointing at the end pose.
 * - Normally the element shows its end pose and the engine draws its start pose as a
 *   translucent ghost (RenderOptions.ghostIds); clicking the ghost edits the start pose.
 * - While setting the start pose it's the other way round: the element is drawn posed and
 *   the end pose is a dashed outline.
 */
function MotionPaths(props: { section: Section; movers: Element[]; posed: Set<string>; toSurface: (r: Box) => Box | null }) {
  const { section, movers, posed, toSurface } = props;
  const paths = movers.flatMap((el) => {
    const start = toSurface(posedBox(el));
    const end = toSurface(el);
    return start && end ? [{ el, start, end, a: center(start), b: center(end) }] : [];
  });
  if (paths.length === 0) return null;

  const onGhostDown = (e: React.PointerEvent, el: Element, end: Box) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    // Where the ghost overlaps the element itself, a drag still moves the element.
    const surface = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    if (insideBox(end, e.clientX - surface.left, e.clientY - surface.top)) return startMove(e, section);
    useUi.getState().select([el.id], section.id);
    useUi.getState().set({ poseEdit: true });
  };

  return (
    <>
      {paths.map(({ el, start, end }) =>
        posed.has(el.id) ? (
          <div key={el.id} className="overlay__ghost" data-testid="pose-ghost" style={boxStyle(end)} />
        ) : (
          <div
            key={el.id}
            className="overlay__ghost-hit"
            data-testid="motion-ghost"
            data-el={el.id}
            title="Start pose: click to edit"
            style={boxStyle(start)}
            onPointerDown={(e) => onGhostDown(e, el, end)}
            onWheel={(e) => getScroller()?.scrollBy({ top: e.deltaY, left: 0 })}
          />
        ),
      )}
      <svg className="overlay__paths" aria-hidden="true">
        <defs>
          <marker id="mg-path-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" className="overlay__arrow" />
          </marker>
        </defs>
        {paths.map(({ el, a, b }) => (
          <g key={el.id} data-testid="motion-path" data-el={el.id}>
            <circle cx={a.x} cy={a.y} r={3} className="overlay__path-start" />
            {Math.hypot(b.x - a.x, b.y - a.y) > 4 && (
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="overlay__path" markerEnd="url(#mg-path-arrow)" />
            )}
          </g>
        ))}
      </svg>
    </>
  );
}

const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/** Whether a point lies inside a (rotated) box. */
function insideBox(b: Box, x: number, y: number): boolean {
  const c = center(b);
  const r = (-b.rotation * Math.PI) / 180;
  const dx = x - c.x;
  const dy = y - c.y;
  const lx = dx * Math.cos(r) - dy * Math.sin(r);
  const ly = dx * Math.sin(r) + dy * Math.cos(r);
  return Math.abs(lx) <= b.width / 2 && Math.abs(ly) <= b.height / 2;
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
