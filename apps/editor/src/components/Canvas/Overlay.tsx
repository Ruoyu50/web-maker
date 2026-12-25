import { useState } from 'react';
import { PAGE_WIDTH, PHASES, stageHeight, type Element, type Phase, type Project, type Section } from '@mg/schema';
import { posedBox } from '../../model/behavior';
import { aabb, intersects, unionRects, type Box, type Rect } from '../../model/geometry';
import { getElements, sectionOf, selectionBounds } from '../../model/sectionOps';
import type { HandleDir, Part } from '../../model/transform';
import { editText, selectSection } from '../../store/actions';
import { currentSection, hintId, selectedGhosts, shownIds } from '../../store/selectors';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { FloatingPanel } from '../Panel/FloatingPanel';
import { dotPlace, elementIdUnder, getScroller, sectionRectOnSurface, stageRectToSurface, surfaceSize } from './canvasGeom';
import { startGhostRotate, startGhostScale, startPress, startResize, startRotate } from './gestures';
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
  const ghostRefs = useUi((s) => s.ghosts);
  const shown = shownIds({ selectedIds, ghosts: ghostRefs, marquee });
  const hint = useUi(hintId);
  /** The path under the pointer. */
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);

  const section = currentSection(project, sectionId);
  const toSurface = (r: Box | Rect, sid = section?.id): Box | null => {
    const s = sid ? stageRectToSurface(sid, r) : null;
    return s && { ...s, rotation: 'rotation' in r ? r.rotation : 0 };
  };

  const selected = section ? getElements(section, selectedIds) : [];
  const selectedPoses = selectedGhosts(section, ghostRefs);
  /** Only one ghost is selected: the frame and its handles are on it. */
  const active = selected.length === 0 && selectedPoses.length === 1 ? selectedPoses[0]! : null;
  const hoverOwner = hoveredId ? project.sections.find((s) => s.elements.some((e) => e.id === hoveredId)) : undefined;
  const hovered = hoverOwner && !selectedIds.includes(hoveredId!) ? hoverOwner.elements.find((e) => e.id === hoveredId) : undefined;
  const single = selected.length === 1 ? selected[0] : undefined;
  // Elements selected together with ghosts can only be moved: no frame.
  const frameSource: Box | null = active
    ? posedBox(active.el, active.phase)
    : selectedPoses.length > 0
      ? null
      : single
      ? single
      : section && selected.length > 1
        ? { ...selectionBounds(section, selectedIds)!, rotation: 0 }
        : null;
  const frame = frameSource && toSurface(frameSource);
  const sectionBand = section && sectionSelected ? sectionRectOnSurface(section.id) : null;
  const ghostsOf = (ids: readonly string[]): Ghost[] =>
    project.sections.flatMap((s) =>
      getElements(s, ids).flatMap((el) =>
        PHASES.flatMap((phase) => {
          const box = el[phase] && toSurface(posedBox(el, phase), s.id);
          const home = box && toSurface(el, s.id);
          const isSelected = selectedPoses.some((g) => g.el.id === el.id && g.phase === phase);
          return box && home ? [{ key: el.id + phase, section: s, el, phase, box, home, selected: isSelected, active: isSelected && !!active }] : [];
        }),
      ),
    );
  const ghosts = ghostsOf(shown);
  const hot = dragging || marquee ? undefined : ghosts.find((g) => g.key === hoveredPath);
  const homes = selected.map((el) => toSurface(el)).filter((b): b is Box => !!b);
  const poses = ghosts.filter((g) => g.selected);
  /** What the panel sits beside, and what it had better not cover. */
  const anchor = frame ?? unionRects(homes.map(aabb)) ?? poses[0]?.box ?? sectionBand;
  // Ghosts scale evenly: corners only.
  const handles = active ? CORNERS : single?.type === 'text' ? TEXT_HANDLES : HANDLES;

  return (
    <div className="overlay">
      <MotionPaths ghosts={ghosts} hints={hint ? ghostsOf([hint]) : []} hot={hot?.key ?? null} onHover={setHoveredPath} />
      {project.sections.map((s) => (
        <SectionChip key={s.id} section={s} active={sectionSelected && s.id === sectionId} />
      ))}
      {sectionBand && <div className="overlay__section" data-testid="section-outline" style={boxStyle({ ...sectionBand, rotation: 0 })} />}
      {hovered && hoverOwner && <Outline box={toSurface(hovered, hoverOwner.id)} className="overlay__hover" />}
      {(selected.length > 1 || selectedPoses.length > 0) && selected.map((e) => <Outline key={e.id} box={toSurface(e)} className="overlay__member" />)}
      <Dots project={project} shown={shown} hint={hint} />
      <Ghosts ghosts={ghosts} hot={hot?.key ?? null} />
      {hot && <Outline box={hot.home} className="overlay__path-end" />}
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
      {!dragging && !editing && !marquee && anchor && section && (
        <FloatingPanel project={project} section={section} anchor={anchor} avoid={ghosts.map((g) => (g.active ? g.home : g.box))} paths={ghosts.map((g) => [center(g.home), center(g.box)])} />
      )}
    </div>
  );
}

/** Where an element enters from or leaves to, in surface px. `home` is its normal place. */
interface Ghost {
  key: string;
  section: Section;
  el: Element;
  phase: Phase;
  box: Box;
  home: Box;
  selected: boolean;
  /** The only thing selected. */
  active: boolean;
}

const LABELS: Record<Phase, string> = { enter: 'Enter', leave: 'Leave' };
const TAG = { width: 40, height: 16, gap: 4 };

const wheel = (e: React.WheelEvent) => getScroller()?.scrollBy({ top: e.deltaY, left: 0 });

/**
 * Motion paths, like After Effects: a dashed arrow from where an element enters to where it stays,
 * and from there to where it leaves. Drag one to move both its ends. The area to press is wider
 * than the line. It lies under everything else in the overlay, and where it crosses an element of
 * the page the element comes first. `hints` are only there to be seen.
 */
function MotionPaths({ ghosts, hints, hot, onHover }: { ghosts: Ghost[]; hints: Ghost[]; hot: string | null; onHover: (key: string | null) => void }) {
  if (ghosts.length + hints.length === 0) return null;
  const hover = (key: string | null, elementId: string | null) => {
    onHover(key);
    setHovered(elementId);
  };
  const onDown = (e: React.PointerEvent, g: Ghost) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (!pressElementUnder(e)) startPress(e, g.section, [{ id: g.el.id, phase: 'home' }, { id: g.el.id, phase: g.phase }]);
  };

  return (
    <svg className="overlay__paths" aria-hidden="true">
      <defs>
        <marker id="mg-path-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" className="overlay__arrow" />
        </marker>
      </defs>
      {hints.map((g) => {
        const line = lineOf(g);
        return (
          <g key={g.key} data-testid="motion-path-hint" data-phase={g.phase} className="overlay__path-group--hint">
            <line {...line} className="overlay__path" markerEnd="url(#mg-path-arrow)" />
          </g>
        );
      })}
      {ghosts.map((g) => {
        const line = lineOf(g);
        return (
          <g key={g.key} data-testid="motion-path" data-el={g.el.id} data-phase={g.phase} className={hot === g.key ? 'overlay__path-group--hot' : ''}>
            <circle cx={line.x1} cy={line.y1} r={3} className="overlay__path-start" />
            {Math.hypot(line.x2 - line.x1, line.y2 - line.y1) > 4 && (
              <>
                <line {...line} className="overlay__path" markerEnd="url(#mg-path-arrow)" />
                <line
                  {...line}
                  className="overlay__path-hit"
                  data-testid={`path-${g.phase}`}
                  style={{ cursor: hot === g.key ? 'move' : 'default' }}
                  onPointerMove={(e) => {
                    if (e.buttons !== 0) return;
                    const id = elementIdUnder(e.clientX, e.clientY);
                    hover(id ? null : g.key, id);
                  }}
                  onPointerLeave={(e) => e.buttons === 0 && hover(null, null)}
                  onPointerDown={(e) => onDown(e, g)}
                  onDoubleClick={(e) => editText(elementIdUnder(e.clientX, e.clientY))}
                  onWheel={wheel}
                />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function lineOf({ phase, box, home }: Ghost) {
  const [a, b] = phase === 'enter' ? [center(box), center(home)] : [center(home), center(box)];
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}

const setHovered = (id: string | null) => useUi.getState().hoveredId !== id && useUi.getState().set({ hoveredId: id });

/** Paths and dots give way to the page's elements: press the one under the pointer, if any. */
function pressElementUnder(e: React.PointerEvent): boolean {
  const id = elementIdUnder(e.clientX, e.clientY);
  const project = useDocument.getState().project;
  const owner = id && project ? sectionOf(project, id) : undefined;
  if (id && owner) startPress(e, owner, [{ id, phase: 'home' }]);
  return !!owner;
}

/**
 * Elements whose ghosts aren't on show have a dot in the middle of each: filled for Enter, hollow
 * for Leave. Press one to select (and drag) that ghost. The area to press is larger than the dot,
 * and lies under the ghosts and handles of the selection.
 */
function Dots({ project, shown, hint }: { project: Project; shown: readonly string[]; hint: string | null }) {
  const tool = useUi((s) => s.tool);
  return project.sections.flatMap((section) =>
    section.elements.flatMap((el) =>
      PHASES.map((phase) => {
        const at = el[phase] && !shown.includes(el.id) && dotPlace(section.id, el, phase);
        if (!at) return null;
        const hover = (e: React.PointerEvent) => {
          if (e.buttons === 0) setHovered(elementIdUnder(e.clientX, e.clientY) ?? el.id);
        };
        return (
          <div
            key={el.id + phase}
            className={`overlay__dot ${hint === el.id ? 'overlay__dot--hot' : ''}`}
            data-testid={`dot-${phase}`}
            data-el={el.id}
            title={`${el.name}: ${LABELS[phase]}`}
            style={{ left: at.x, top: at.y, pointerEvents: tool === 'move' ? 'auto' : 'none' }}
            onPointerMove={hover}
            onPointerLeave={(e) => e.buttons === 0 && setHovered(null)}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              if (!pressElementUnder(e)) startPress(e, section, [{ id: el.id, phase }]);
            }}
            onDoubleClick={(e) => editText(elementIdUnder(e.clientX, e.clientY))}
            onWheel={wheel}
          >
            <span className={phase === 'leave' ? 'overlay__dot-mark overlay__dot-mark--out' : 'overlay__dot-mark'} />
          </div>
        );
      }),
    ),
  );
}

/**
 * The ghosts themselves are drawn by the engine (RenderOptions.ghostIds); here each gets an
 * outline and a name to press. Where a ghost overlaps its element, the element comes first unless
 * the ghost is selected already; then a click without dragging goes back to the element.
 */
function Ghosts({ ghosts, hot }: { ghosts: Ghost[]; hot: string | null }) {
  const onDown = (e: React.PointerEvent, g: Ghost, tag: boolean) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const surface = e.currentTarget.parentElement!.getBoundingClientRect();
    const overElement = !tag && insideBox(g.home, e.clientX - surface.left, e.clientY - surface.top);
    const home: Part[] = [{ id: g.el.id, phase: 'home' }];
    if (overElement && !g.selected) return startPress(e, g.section, home);
    startPress(e, g.section, [{ id: g.el.id, phase: g.phase }], overElement ? home : undefined);
  };
  const className = (g: Ghost) =>
    `overlay__ghost ${g.active ? 'overlay__ghost--active' : g.selected ? 'overlay__ghost--selected' : ''} ${hot === g.key ? 'overlay__ghost--hot' : ''}`;

  return (
    <>
      {ghosts.map((g) => (
        <div
          key={g.key}
          className={className(g)}
          data-testid={`ghost-${g.phase}`}
          data-el={g.el.id}
          data-selected={g.selected}
          style={boxStyle(g.box)}
          onPointerDown={(e) => onDown(e, g, false)}
          onWheel={wheel}
        />
      ))}
      {ghosts.map((g) => (
        <div
          key={g.key}
          className="overlay__ghost-tag"
          data-testid={`ghost-tag-${g.phase}`}
          style={tagPlace(g)}
          onPointerDown={(e) => onDown(e, g, true)}
          onWheel={wheel}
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
