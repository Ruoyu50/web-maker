import { useLayoutEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { pageMap, PHASES, sectionScreens, type Element, type Phase, type Project, type Section } from '@mg/schema';
import { appearPoint, baseColor, type PageLayout } from '@mg/engine';
import { trackPointer } from '../../lib/drag';
import type { Edge } from '../../model/behavior';
import { dragMoveTime, reorderSection, selectSection, switchPin } from '../../store/actions';
import { ownerIds } from '../../store/selectors';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { getScroller, getView, keepView } from '../Canvas/canvasGeom';
import { useCanvasTick } from '../Canvas/useCanvasTick';

const DOT_X = 89;
const BAR_LEFT = 98;
const LANE = 9;
const LANES = 6;
/** Height of a section's name and pushpin. */
const ROW = 14;
/** Pointer travel (px) before pressing a section's name becomes a drag. */
const DRAG_SLOP = 3;

interface Reorder {
  id: string;
  from: number;
  /** Insertion point among the current sections: 0 = before the first, n = after the last. */
  target: number;
  /** Pointer, in track px. */
  y: number;
}

/**
 * The whole page's scroll length, top to bottom, beside the canvas. Scroll distance is the
 * timeline: the top edge of the window box is the current scroll position.
 * - Sections are blocks with their names; pinned stretches are hatched bands. Drag a name up
 *   or down to reorder the sections (like layers); click it to select the section and go there.
 * - The pushpin beside a name shows whether the section is pinned, and switches it.
 * - Each element that enters or leaves has a lane showing when it enters, stays and leaves
 *   (MoveBar); drag the edges to change them.
 * - A dot marks where an Appear plays, a ring where an element fades out.
 * - Click (or drag) anywhere else to jump the page there.
 *
 * `readOnly` (Preview's guides): nothing can be edited, clicking still jumps.
 */
export function ScrollRuler({ project, readOnly = false }: { project: Project; readOnly?: boolean }) {
  useCanvasTick();
  const trackRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const [reorder, setReorder] = useState<Reorder | null>(null);
  const selectedIds = useUi(useShallow(ownerIds));

  useLayoutEffect(() => {
    const track = trackRef.current!;
    const measure = () => setHeight(track.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => ro.disconnect();
  }, []);

  const map = pageMap(project.sections);
  const k = height / map.total; // ruler px per screen
  const scroller = getScroller();
  const layout = getView()?.layout;
  const screen = layout?.screen ?? 1;
  const at = scroller ? scroller.scrollTop / screen : 0;
  const n = project.sections.length;

  /** Where a section would go if dropped at track y: count the sections whose middle is above. */
  const insertionAt = (y: number) =>
    project.sections.filter((s, i) => (map.starts[i]! + sectionScreens(s) / 2) * k < y).length;

  /** Press a section's name: drag to reorder; a plain click selects it and scrolls to it. */
  const onNameDown = (e: React.PointerEvent, section: Section, index: number) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const top = trackRef.current!.getBoundingClientRect().top;
    const y0 = e.clientY;
    let dragging = false;
    let target = index;
    trackPointer({
      move(ev) {
        if (!dragging && Math.abs(ev.clientY - y0) < DRAG_SLOP) return;
        dragging = true;
        const y = ev.clientY - top;
        target = insertionAt(y);
        setReorder({ id: section.id, from: index, target, y });
      },
      up() {
        setReorder(null);
        if (dragging) {
          // Dropping it next to itself changes nothing (and adds no undo step).
          if (target !== index && target !== index + 1) reorderSection(section.id, target > index ? target - 1 : target);
          return;
        }
        selectSection(section.id);
        const sc = getScroller();
        const view = getView();
        if (sc && view) sc.scrollTop = map.starts[index]! * view.layout.screen;
      },
    });
  };

  /** Jump the page so the window's top is at the pointer, and keep following while dragging. */
  const onTrackDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !k) return;
    const top = trackRef.current!.getBoundingClientRect().top;
    const jump = (clientY: number) => {
      const sc = getScroller();
      const view = getView();
      if (!sc || !view) return;
      sc.scrollTop = Math.max(0, (clientY - top) / k) * view.layout.screen;
    };
    jump(e.clientY);
    trackPointer({ move: (ev) => jump(ev.clientY), up: () => {} });
  };

  const dragged = reorder ? project.sections.find((s) => s.id === reorder.id) : undefined;

  return (
    <aside className={`ruler ${readOnly ? 'ruler--overlay' : ''}`} data-testid="scroll-ruler" aria-label="Scroll ruler">
      <div className="ruler__track" ref={trackRef} onPointerDown={onTrackDown}>
        {k > 0 &&
          project.sections.map((s, i) => {
            const start = map.starts[i]!;
            // A very short section gets a smaller first line, so nothing in it is cut off or overlaps.
            const row = Math.max(4, Math.min(ROW, sectionScreens(s) * k - 2));
            const movers = s.elements.filter((el) => el.enter || el.leave);
            return (
              <div key={s.id}>
                <div
                  className={`ruler__section ${reorder?.id === s.id ? 'ruler__section--dragging' : ''}`}
                  data-testid="ruler-section"
                  style={{ top: start * k, height: sectionScreens(s) * k, paddingTop: row < ROW ? 1 : 3 }}
                  title={`${s.name}: screens ${fmt(start)}–${fmt(start + sectionScreens(s))}`}
                >
                  <span className="ruler__swatch" style={{ background: s.background }} />
                  <span
                    className={`ruler__name ${readOnly ? '' : 'ruler__name--draggable'}`}
                    data-testid="ruler-section-label"
                    style={{ height: row, lineHeight: `${row}px`, fontSize: Math.min(11, row) }}
                    title={readOnly ? undefined : 'Drag to reorder sections; click to go to this section'}
                    onPointerDown={readOnly ? undefined : (e) => onNameDown(e, s, i)}
                  >
                    {s.name}
                  </span>
                  <PinButton section={s} size={row} readOnly={readOnly} />
                </div>
                {s.pin > 0 && (
                  <div className="ruler__pin" data-testid="ruler-pin" style={{ top: start * k, height: s.pin * k }}>
                    {s.pin * k >= ROW * 2 + 5 && <span>Pinned {fmt(s.pin)}</span>}
                  </div>
                )}
                {layout && <Marks section={s} sectionStart={start} k={k} layout={layout} />}
                {movers.map((el, lane) => (
                  <MoveBar
                    key={el.id}
                    el={el}
                    section={s}
                    sectionStart={start}
                    k={k}
                    lane={lane % LANES}
                    selected={!readOnly && selectedIds.includes(el.id)}
                    readOnly={readOnly}
                  />
                ))}
              </div>
            );
          })}
        {k > 0 && (
          <div className="ruler__view" data-testid="ruler-view" style={{ top: at * k, height: Math.min(1, map.total) * k }} />
        )}
        {reorder && dragged && (
          <>
            <div
              className="ruler__insert"
              data-testid="ruler-insert"
              style={{ top: (reorder.target >= n ? map.total : map.starts[reorder.target]!) * k }}
            />
            <div className="ruler__drag-label" style={{ top: reorder.y }}>
              <span className="ruler__swatch" style={{ background: dragged.background }} />
              {dragged.name}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

/** Filled and orange while the section is pinned, a faint outline while it isn't. */
function PinButton({ section, size, readOnly }: { section: Section; size: number; readOnly: boolean }) {
  const on = section.pin > 0;
  const now = on ? `Pinned: stays on screen for ${fmt(section.pin)} ${section.pin === 1 ? 'screen' : 'screens'} of scrolling` : 'Not pinned: scrolls on with the page';
  const common = {
    className: `ruler__pushpin ${on ? 'ruler__pushpin--on' : ''} ${readOnly ? 'ruler__pushpin--static' : ''}`,
    'data-testid': 'ruler-pushpin',
    style: { width: size, height: size },
    // Neither the section's name nor the ruler (which would jump there) gets the press.
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
  };
  const icon = (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 1.5h6v1.6l-1 .8v3.3l2.2 2v1.5H8.7V14L8 15.2 7.3 14v-3.3H3.8V9.2l2.2-2V3.9l-1-.8z" />
    </svg>
  );
  if (readOnly) return <span {...common} role="img" aria-label={`${section.name}: ${now}`} title={now}>{icon}</span>;
  return (
    <button
      {...common}
      type="button"
      aria-pressed={on}
      aria-label={`Pin ${section.name}`}
      title={`${now}. Click to ${on ? 'stop pinning it' : 'pin it'}.`}
      onClick={() => keepView(() => switchPin(section.id))}
    >
      {icon}
    </button>
  );
}

/** A dot where each Appear plays, a ring where an element fades out. */
function Marks({ section, sectionStart, k, layout }: { section: Section; sectionStart: number; k: number; layout: PageLayout }) {
  return (
    <>
      {section.elements.map((el) => {
        const color = baseColor(el) ?? 'var(--accent)';
        const marks = [];
        if (el.appear.type !== 'none') {
          // Elements already in view when the page opens appear right away, at the top.
          const at = Math.max(0, sectionStart + appearPoint(section, el, layout));
          marks.push(
            <div
              key={`a${el.id}`}
              className="ruler__dot"
              data-testid="ruler-appear"
              data-el={el.id}
              title={`${el.name}: appears (${el.appear.type}) at ${fmt(at)}`}
              style={{ top: at * k, left: DOT_X, background: color }}
            />,
          );
        }
        if (el.appear.fadeOut !== null) {
          const at = sectionStart + el.appear.fadeOut;
          marks.push(
            <div
              key={`o${el.id}`}
              className="ruler__dot ruler__dot--out"
              data-testid="ruler-fade-out"
              data-el={el.id}
              title={`${el.name}: fades out at ${fmt(at)}`}
              style={{ top: at * k, left: DOT_X, borderColor: color }}
            />,
          );
        }
        return marks;
      })}
    </>
  );
}

/**
 * One element's lane: a bar for Enter, a bar for Leave, and a thin line for the time it stays.
 * Enter's bar gets stronger downwards and Leave's fades out. Drag a bar's ends to change when
 * it starts and stops, a bar to move it, or the line to move both.
 */
function MoveBar(props: { el: Element; section: Section; sectionStart: number; k: number; lane: number; selected: boolean; readOnly: boolean }) {
  const { el, section, sectionStart, k, lane, selected, readOnly } = props;
  const color = baseColor(el) ?? 'var(--accent)';
  const faint = `color-mix(in srgb, ${color} 30%, transparent)`;
  const place = (from: number, to: number) => ({ top: (sectionStart + from) * k, height: (to - from) * k, left: BAR_LEFT + lane * LANE });
  const stay = { from: el.enter?.to ?? 0, to: el.leave?.from ?? section.pin };

  const startDrag = (e: React.PointerEvent, phase: Phase, edge: Edge | 'all') => {
    e.stopPropagation();
    if (e.button !== 0) return;
    useUi.getState().select([el.id], section.id);
    const y0 = e.clientY;
    let started = false;
    trackPointer({
      move(ev) {
        if (!started) {
          if (Math.abs(ev.clientY - y0) < 2) return;
          started = true;
          useDocument.getState().beginGesture();
        }
        dragMoveTime(section.id, el.id, phase, edge, (ev.clientY - y0) / k);
      },
      up() {
        if (started) useDocument.getState().endGesture();
      },
    });
  };

  return (
    <>
      {stay.to > stay.from && (
        <div
          className={`ruler__stay ${readOnly ? 'ruler__stay--static' : ''}`}
          data-testid="ruler-stay"
          data-el={el.id}
          title={readOnly ? undefined : `${el.name}: stays from ${fmt(stay.from)} to ${fmt(stay.to)}`}
          style={{ ...place(stay.from, stay.to), background: color }}
          onPointerDown={readOnly ? undefined : (e) => startDrag(e, el.enter ? 'enter' : 'leave', 'all')}
        />
      )}
      {PHASES.map((phase) => {
        const move = el[phase];
        if (!move) return null;
        return (
          <div
            key={phase}
            className={`ruler__bar ${selected ? 'ruler__bar--selected' : ''} ${readOnly ? 'ruler__bar--static' : ''}`}
            data-testid="ruler-bar"
            data-el={el.id}
            data-phase={phase}
            title={readOnly ? undefined : `${el.name}: ${phase === 'enter' ? 'enters' : 'leaves'} from ${fmt(move.from)} to ${fmt(move.to)} screens into its section`}
            style={{ ...place(move.from, move.to), background: `linear-gradient(${phase === 'enter' ? `${faint}, ${color}` : `${color}, ${faint}`})` }}
            onPointerDown={readOnly ? undefined : (e) => startDrag(e, phase, 'both')}
          >
            {!readOnly &&
              (['from', 'to'] as const).map((edge) => (
                <div key={edge} className={`ruler__handle ruler__handle--${edge}`} data-edge={edge} onPointerDown={(e) => startDrag(e, phase, edge)} />
              ))}
          </div>
        );
      })}
    </>
  );
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);
