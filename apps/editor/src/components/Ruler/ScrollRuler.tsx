import { useLayoutEffect, useRef, useState } from 'react';
import { pageMap, sectionScreens, type Element, type Project, type Section } from '@mg/schema';
import { appearPoint, baseColor, type PageLayout } from '@mg/engine';
import { trackPointer } from '../../lib/drag';
import { reorderSection, selectSection, setMoveRange } from '../../store/actions';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { getScroller, getView } from '../Canvas/canvasGeom';
import { useCanvasTick } from '../Canvas/useCanvasTick';

const DOT_X = 89;
const BAR_LEFT = 98;
const LANE = 9;
const LANES = 6;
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
 * - Each "move while scrolling" is a bar from where it starts to where it ends; drag the bar or
 *   its ends to change the range.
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
  const selectedIds = useUi((s) => s.selectedIds);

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
            const movers = s.elements.filter((el) => el.move);
            return (
              <div key={s.id}>
                <div
                  className={`ruler__section ${reorder?.id === s.id ? 'ruler__section--dragging' : ''}`}
                  data-testid="ruler-section"
                  style={{ top: start * k, height: sectionScreens(s) * k }}
                  title={`${s.name}: screens ${fmt(start)}–${fmt(start + sectionScreens(s))}`}
                >
                  <span className="ruler__swatch" style={{ background: s.background }} />
                  <span
                    className={`ruler__name ${readOnly ? '' : 'ruler__name--draggable'}`}
                    data-testid="ruler-section-label"
                    title={readOnly ? undefined : 'Drag to reorder sections; click to go to this section'}
                    onPointerDown={readOnly ? undefined : (e) => onNameDown(e, s, i)}
                  >
                    {s.name}
                  </span>
                </div>
                {s.pin > 0 && (
                  <div className="ruler__pin" data-testid="ruler-pin" style={{ top: start * k, height: s.pin * k }}>
                    <span>Pinned {fmt(s.pin)}</span>
                  </div>
                )}
                {layout && <Marks section={s} sectionStart={start} k={k} layout={layout} />}
                {movers.map((el, lane) => (
                  <MoveBar
                    key={el.id}
                    el={el}
                    sectionId={s.id}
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

function MoveBar(props: { el: Element; sectionId: string; sectionStart: number; k: number; lane: number; selected: boolean; readOnly: boolean }) {
  const { el, sectionId, sectionStart, k, lane, selected, readOnly } = props;
  const move = el.move!;
  const color = baseColor(el) ?? 'var(--accent)';

  const startDrag = (e: React.PointerEvent, edge: 'from' | 'to' | 'both') => {
    e.stopPropagation();
    if (e.button !== 0) return;
    useUi.getState().select([el.id], sectionId);
    const y0 = e.clientY;
    const base = { from: move.from, to: move.to };
    let started = false;
    trackPointer({
      move(ev) {
        const d = (ev.clientY - y0) / k;
        if (!started) {
          if (Math.abs(ev.clientY - y0) < 2) return;
          started = true;
          useDocument.getState().beginGesture();
        }
        setMoveRange(sectionId, el.id, base.from + d, base.to + d, edge);
      },
      up() {
        if (started) useDocument.getState().endGesture();
      },
    });
  };

  if (readOnly) {
    return (
      <div
        className="ruler__bar ruler__bar--static"
        data-testid="ruler-bar"
        data-el={el.id}
        style={{ top: (sectionStart + move.from) * k, height: (move.to - move.from) * k, left: BAR_LEFT + lane * LANE, background: color }}
      />
    );
  }

  return (
    <div
      className={`ruler__bar ${selected ? 'ruler__bar--selected' : ''}`}
      data-testid="ruler-bar"
      data-el={el.id}
      title={`${el.name}: moves from ${fmt(move.from)} to ${fmt(move.to)} screens into its section`}
      style={{
        top: (sectionStart + move.from) * k,
        height: (move.to - move.from) * k,
        left: BAR_LEFT + lane * LANE,
        background: color,
      }}
      onPointerDown={(e) => startDrag(e, 'both')}
    >
      <div className="ruler__handle ruler__handle--from" data-edge="from" onPointerDown={(e) => startDrag(e, 'from')} />
      <div className="ruler__handle ruler__handle--to" data-edge="to" onPointerDown={(e) => startDrag(e, 'to')} />
    </div>
  );
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);
