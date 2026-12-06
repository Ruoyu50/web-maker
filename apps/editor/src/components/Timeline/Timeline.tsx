import { useMemo, useRef, useState } from 'react';
import { computeSchedule } from '@mg/engine';
import type { Element, Section } from '@mg/schema';
import { trackPointer } from '../../lib/drag';
import { chainedAfter, leadTrack } from '../../model/tracks';
import { useCurrentSection, useProject } from '../../store/selectors';
import { useDocument } from '../../store/documentStore';
import { reorderTimeline, shiftTimingLive, trackTarget } from '../../store/trackActions';
import { useUi } from '../../store/uiStore';
import { TimelineRow } from './TimelineRow';

const ROW_HEIGHT = 26;
const SNAP = 0.05;

/**
 * Bottom timeline, collapsed by default. Open: one bar per animated element in timeline order
 * (in → hold → out). Drag a bar to change when it starts (Alt: only that bar); drag ⠿ to reorder.
 */
export function Timeline() {
  const open = useUi((s) => s.timelineOpen);
  const set = useUi((s) => s.set);
  const section = useCurrentSection();
  const project = useProject();
  const schedule = useMemo(() => (section && project ? computeSchedule(section, project) : null), [section, project]);
  const count = schedule?.order.length ?? 0;

  return (
    <footer className={`timeline ${open ? 'is-open' : ''}`} data-testid="timeline">
      <div className="timeline__header">
        <button className="timeline__toggle" onClick={() => set({ timelineOpen: !open })} aria-expanded={open} data-testid="timeline-toggle">
          {open ? '▾' : '▸'} Timeline
          <span className="timeline__meta">
            {count} animated element{count === 1 ? '' : 's'}
            {schedule && schedule.duration > 0 ? ` · ${schedule.duration.toFixed(2)} s` : ''}
          </span>
        </button>
        <button className="btn btn--small" onClick={() => set({ previewOpen: true, previewMode: 'section' })} disabled={count === 0}>
          ▶ Play
        </button>
      </div>
      {open && section && schedule && (
        count === 0 ? (
          <p className="empty-hint">Add an In, Out, Emphasis or Loop track in the Animate tab to see it here.</p>
        ) : (
          <TimelineBody section={section} schedule={schedule} />
        )
      )}
    </footer>
  );
}

function TimelineBody({ section, schedule }: { section: Section; schedule: NonNullable<ReturnType<typeof computeSchedule>> }) {
  const lanesRef = useRef<HTMLDivElement>(null);
  const selectedIds = useUi((s) => s.selectedIds);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const total = Math.max(3, Math.ceil(schedule.duration + 0.5));
  const byId = new Map(section.elements.map((e) => [e.id, e]));

  /**
   * Drag a bar sideways: shift the element's lead track (its first in, emphasis or out). Later
   * elements chained "after previous" follow; with Alt held only this bar moves.
   */
  const onBarDown = (e: React.PointerEvent, el: Element) => {
    const lead = leadTrack(el);
    if (!lead || e.button !== 0) return;
    e.preventDefault();
    useUi.getState().select([el.id]);
    const { refs, detach } = trackTarget(section, el.id, lead);
    const chained = chainedAfter(section, refs);
    const lane = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    const startX = e.clientX;
    useDocument.getState().beginGesture();
    trackPointer({
      move(ev) {
        const dt = Math.round((((ev.clientX - startX) / lane.width) * total) / SNAP) * SNAP;
        shiftTimingLive(refs, dt, detach, ev.altKey ? chained : []);
      },
      up() {
        useDocument.getState().endGesture();
      },
    });
  };

  /** Drag the handle up/down: move the element in the timeline order. */
  const onHandleDown = (e: React.PointerEvent, el: Element, from: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const top = lanesRef.current!.getBoundingClientRect().top;
    const slot = (y: number) => Math.max(0, Math.min(schedule.order.length, Math.round((y - top) / ROW_HEIGHT)));
    trackPointer({
      move(ev) {
        setDropIndex(slot(ev.clientY));
      },
      up(ev) {
        setDropIndex(null);
        const to = slot(ev.clientY);
        if (to !== from && to !== from + 1) reorderTimeline(el.id, to > from ? to - 1 : to);
      },
    });
  };

  return (
    <div className="timeline__body" data-testid="timeline-body">
      <div className="tl-ruler">
        <div className="tl-ruler__spacer" />
        <div className="tl-ruler__lane">
          {Array.from({ length: total + 1 }, (_, s) => (
            <span key={s} className="tl-ruler__tick" style={{ left: `${(s / total) * 100}%` }}>
              {s}s
            </span>
          ))}
        </div>
      </div>
      <div className="tl-rows" ref={lanesRef}>
        {schedule.spans.map((span, i) => {
          const el = byId.get(span.elementId);
          if (!el) return null;
          return (
            <TimelineRow
              key={el.id}
              element={el}
              span={span}
              total={total}
              selected={selectedIds.includes(el.id)}
              dropBefore={dropIndex === i}
              onSelect={() => useUi.getState().select([el.id])}
              onBarDown={(e) => onBarDown(e, el)}
              onHandleDown={(e) => onHandleDown(e, el, i)}
            />
          );
        })}
        {dropIndex === schedule.order.length && <div className="tl-drop-end" />}
      </div>
    </div>
  );
}
