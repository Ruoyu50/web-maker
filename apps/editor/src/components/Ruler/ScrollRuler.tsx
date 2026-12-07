import { useLayoutEffect, useRef, useState } from 'react';
import { pageMap, sectionScreens, type Element, type Project } from '@mg/schema';
import { baseColor } from '@mg/engine';
import { trackPointer } from '../../lib/drag';
import { setMoveRange } from '../../store/actions';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { getScroller, getView } from '../Canvas/canvasGeom';
import { useCanvasTick } from '../Canvas/useCanvasTick';

const BAR_LEFT = 92;
const LANE = 11;
const LANES = 6;

/**
 * The whole page's scroll length, top to bottom, beside the canvas. Scroll distance is the
 * timeline: the top edge of the window box is the current scroll position.
 * - Sections are blocks with their names; pinned stretches are hatched bands.
 * - Each "move while scrolling" is a bar from where it starts to where it ends; drag the bar or
 *   its ends to change the range.
 * - Click (or drag) anywhere else to jump the page there.
 */
export function ScrollRuler({ project }: { project: Project }) {
  useCanvasTick();
  const trackRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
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
  const screen = getView()?.layout.screen ?? 1;
  const at = scroller ? scroller.scrollTop / screen : 0;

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

  return (
    <aside className="ruler" data-testid="scroll-ruler" aria-label="Scroll ruler">
      <div className="ruler__track" ref={trackRef} onPointerDown={onTrackDown}>
        {k > 0 &&
          project.sections.map((s, i) => {
            const start = map.starts[i]!;
            const movers = s.elements.filter((el) => el.move);
            return (
              <div key={s.id}>
                <div
                  className="ruler__section"
                  data-testid="ruler-section"
                  style={{ top: start * k, height: sectionScreens(s) * k }}
                  title={`${s.name}: screens ${fmt(start)}–${fmt(start + sectionScreens(s))}`}
                >
                  <span className="ruler__swatch" style={{ background: s.background }} />
                  <span className="ruler__name">{s.name}</span>
                </div>
                {s.pin > 0 && (
                  <div className="ruler__pin" data-testid="ruler-pin" style={{ top: start * k, height: s.pin * k }}>
                    <span>Pinned {fmt(s.pin)}</span>
                  </div>
                )}
                {movers.map((el, lane) => (
                  <MoveBar
                    key={el.id}
                    el={el}
                    sectionId={s.id}
                    sectionStart={start}
                    k={k}
                    lane={lane % LANES}
                    selected={selectedIds.includes(el.id)}
                  />
                ))}
              </div>
            );
          })}
        {k > 0 && (
          <div className="ruler__view" data-testid="ruler-view" style={{ top: at * k, height: Math.min(1, map.total) * k }} />
        )}
      </div>
    </aside>
  );
}

function MoveBar(props: { el: Element; sectionId: string; sectionStart: number; k: number; lane: number; selected: boolean }) {
  const { el, sectionId, sectionStart, k, lane, selected } = props;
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
