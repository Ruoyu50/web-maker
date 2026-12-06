import type { ElementSpan } from '@mg/engine';
import type { Element } from '@mg/schema';

interface Props {
  element: Element;
  span: ElementSpan;
  /** Seconds shown across the lane. */
  total: number;
  selected: boolean;
  dropBefore: boolean;
  onSelect(): void;
  onBarDown(e: React.PointerEvent): void;
  onHandleDown(e: React.PointerEvent): void;
}

const pct = (t: number, total: number) => `${(Math.max(0, t) / total) * 100}%`;

/** One element: in (arrive) → hold (on stage) → out (leave), plus emphasis and loop marks. */
export function TimelineRow({ element, span, total, selected, dropBefore, onSelect, onBarDown, onHandleDown }: Props) {
  const visibleFrom = span.in?.start ?? 0;
  const holdStart = span.in?.end ?? 0;
  const holdEnd = span.out?.start ?? total;
  const end = span.out?.end ?? total;
  const seg = (from: number, to: number): React.CSSProperties => ({
    left: pct(from, total),
    width: pct(Math.max(0, to - from), total),
  });

  return (
    <div
      className={`tl-row ${selected ? 'is-selected' : ''} ${dropBefore ? 'drop-above' : ''}`}
      data-testid="timeline-row"
      data-element-id={element.id}
    >
      <div className="tl-row__name" onClick={onSelect}>
        <span className="tl-row__handle" title="Drag to reorder" data-testid="timeline-handle" onPointerDown={onHandleDown}>
          ⠿
        </span>
        <span className="tl-row__label">{element.name}</span>
      </div>
      <div className="tl-row__lane">
        <div
          className="tl-bar"
          style={seg(visibleFrom, end)}
          data-testid="timeline-bar"
          title="Drag to change when it starts (later elements follow). Alt-drag: move only this one"
          onPointerDown={onBarDown}
        >
          {span.in && <div className="tl-bar__in" style={rel(span.in.start, span.in.end, visibleFrom, end)} />}
          <div className="tl-bar__hold" style={rel(holdStart, holdEnd, visibleFrom, end)} />
          {span.out && <div className="tl-bar__out" style={rel(span.out.start, span.out.end, visibleFrom, end)} />}
          {span.emphasis.map((e, i) => (
            <div key={i} className="tl-bar__emphasis" style={rel(e.start, e.end, visibleFrom, end)} />
          ))}
        </div>
        {span.loopStart !== null && <div className="tl-loop" style={seg(span.loopStart, total)} title="Loop" />}
      </div>
    </div>
  );
}

/** Position of a sub-span inside the bar, in percent of the bar. */
function rel(from: number, to: number, barStart: number, barEnd: number): React.CSSProperties {
  const len = Math.max(barEnd - barStart, 0.0001);
  return { left: `${((from - barStart) / len) * 100}%`, width: `${(Math.max(0, to - from) / len) * 100}%` };
}
