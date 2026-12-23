import { PAGE_WIDTH, PHASES, stageHeight, type Element, type Phase, type Project, type Section } from '@mg/schema';
import { posedBox } from '../../model/behavior';
import { aabb, intersects, type Box, type Rect } from '../../model/geometry';
import { getElements, selectionBounds } from '../../model/sectionOps';
import type { HandleDir } from '../../model/transform';
import { selectSection } from '../../store/actions';
import { activeGhost, currentSection } from '../../store/selectors';
import { useUi } from '../../store/uiStore';
import { FloatingPanel } from '../Panel/FloatingPanel';
import { getScroller, sectionRectOnSurface, stageRectToSurface, surfaceSize } from './canvasGeom';
import { startGhostMove, startGhostRotate, startGhostScale, startMove, startResize, startRotate } from './gestures';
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
  const ghostPhase = useUi((s) => s.ghost);

  const section = currentSection(project, sectionId);
  const toSurface = (r: Box | Rect, sid = section?.id): Box | null => {
    const s = sid ? stageRectToSurface(sid, r) : null;
    return s && { ...s, rotation: 'rotation' in r ? r.rotation : 0 };
  };

  const selected = section ? getElements(section, selectedIds) : [];
  /** The selected ghost: the frame and its handles are on it instead of on the element. */
  const active = activeGhost(section, selectedIds, ghostPhase);
  const hoverOwner = hoveredId ? project.sections.find((s) => s.elements.some((e) => e.id === hoveredId)) : undefined;
  const hovered = hoverOwner && !selectedIds.includes(hoveredId!) ? hoverOwner.elements.find((e) => e.id === hoveredId) : undefined;
  const single = selected.length === 1 ? selected[0] : undefined;
  const frameSource: Box | null = active
    ? posedBox(active.el, active.phase)
    : single
      ? single
      : section && selected.length > 1
        ? { ...selectionBounds(section, selectedIds)!, rotation: 0 }
        : null;
  const frame = frameSource && toSurface(frameSource);
  const ghosts: Ghost[] = section
    ? selected.flatMap((el) =>
        PHASES.flatMap((phase) => {
          const box = el[phase] && toSurface(posedBox(el, phase));
          const home = box && toSurface(el);
          return box && home ? [{ el, phase, box, home, active: active?.phase === phase }] : [];
        }),
      )
    : [];
  // Ghosts scale evenly: corners only.
  const handles = active ? CORNERS : single?.type === 'text' ? TEXT_HANDLES : HANDLES;
  const sectionBand = section && sectionSelected ? sectionRectOnSurface(section.id) : null;

  return (
    <div className="overlay">
      {project.sections.map((s) => (
        <SectionChip key={s.id} section={s} active={sectionSelected && s.id === sectionId} />
      ))}
      {sectionBand && <div className="overlay__section" data-testid="section-outline" style={boxStyle({ ...sectionBand, rotation: 0 })} />}
      {hovered && hoverOwner && <Outline box={toSurface(hovered, hoverOwner.id)} className="overlay__hover" />}
      {(selected.length > 1 || active) && selected.map((e) => <Outline key={e.id} box={toSurface(e)} className="overlay__member" />)}
      {section && ghosts.length > 0 && <MotionPaths section={section} ghosts={ghosts} />}
      {guides && section && <GuideLines section={section} xs={guides.xs} ys={guides.ys} />}
      {frame && section && (
        <div className={`overlay__frame ${active ? 'overlay__frame--pose' : ''}`} data-testid="selection-frame" style={boxStyle(frame)}>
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
                  if (active) startGhostRotate(e, section, active.el, active.phase);
                  else startRotate(e, section);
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
                  if (active) startGhostScale(e, section, active.el, active.phase);
                  else startResize(e, section, dir);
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
        <FloatingPanel project={project} section={section} anchor={frame ?? sectionBand} avoid={[...ghosts.filter((g) => !g.active).map((g) => g.box), ...(active ? [ghosts[0]!.home] : [])]} />
      )}
    </div>
  );
}

/** Where a selected element enters from or leaves to, in surface px. `home` is its normal place. */
interface Ghost {
  el: Element;
  phase: Phase;
  box: Box;
  home: Box;
  active: boolean;
}

const LABELS: Record<Phase, string> = { enter: 'Enter', leave: 'Leave' };
const TAG = { width: 40, height: 16, gap: 4 };

/**
 * Motion paths of the selected elements, like After Effects: a ghost where it enters from and
 * one where it leaves to (drawn by the engine, RenderOptions.ghostIds), each with a name and a
 * dashed arrow to or from the element. Press a ghost, or its name, to select and drag it.
 */
function MotionPaths({ section, ghosts }: { section: Section; ghosts: Ghost[] }) {
  const onDown = (e: React.PointerEvent, g: Ghost, tag: boolean) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const surface = e.currentTarget.parentElement!.getBoundingClientRect();
    const overElement = !tag && insideBox(g.home, e.clientX - surface.left, e.clientY - surface.top);
    // Where a ghost overlaps the element, the element comes first, unless the ghost is selected
    // already; then a click without dragging goes back to the element.
    if (overElement && !g.active) return startMove(e, section);
    startGhostMove(e, section, g.el, g.phase, overElement ? () => useUi.getState().set({ ghost: null }) : undefined);
  };
  const scroll = (e: React.WheelEvent) => getScroller()?.scrollBy({ top: e.deltaY, left: 0 });

  return (
    <>
      <svg className="overlay__paths" aria-hidden="true">
        <defs>
          <marker id="mg-path-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" className="overlay__arrow" />
          </marker>
        </defs>
        {ghosts.map(({ el, phase, box, home }) => {
          const [a, b] = phase === 'enter' ? [center(box), center(home)] : [center(home), center(box)];
          return (
            <g key={el.id + phase} data-testid="motion-path" data-el={el.id} data-phase={phase}>
              <circle cx={a.x} cy={a.y} r={3} className="overlay__path-start" />
              {Math.hypot(b.x - a.x, b.y - a.y) > 4 && (
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="overlay__path" markerEnd="url(#mg-path-arrow)" />
              )}
            </g>
          );
        })}
      </svg>
      {ghosts.map((g) => (
        <div
          key={g.el.id + g.phase}
          className={`overlay__ghost ${g.active ? 'overlay__ghost--active' : ''}`}
          data-testid={`ghost-${g.phase}`}
          data-el={g.el.id}
          style={boxStyle(g.box)}
          onPointerDown={(e) => onDown(e, g, false)}
          onWheel={scroll}
        />
      ))}
      {ghosts.map((g) => (
        <div
          key={g.el.id + g.phase}
          className="overlay__ghost-tag"
          data-testid={`ghost-tag-${g.phase}`}
          style={tagPlace(g)}
          onPointerDown={(e) => onDown(e, g, true)}
          onWheel={scroll}
        >
          {LABELS[g.phase]}
        </div>
      ))}
    </>
  );
}

/**
 * Enter's name sits above its ghost and Leave's below, so they never cover each other. While the
 * element itself is in view they stay in view too, even if the ghost is far away.
 */
function tagPlace({ phase, box, home }: Ghost): React.CSSProperties {
  const r = aabb(box);
  const size = surfaceSize();
  let left = r.x;
  let top = phase === 'enter' ? r.y - TAG.height - TAG.gap : r.y + r.height + TAG.gap;
  if (intersects(home, { x: 0, y: 0, ...size })) {
    left = Math.min(Math.max(left, 0), size.width - TAG.width);
    top = Math.min(Math.max(top, 0), size.height - TAG.height);
  }
  return { left, top, width: TAG.width, height: TAG.height };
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
