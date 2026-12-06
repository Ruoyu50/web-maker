import {
  childrenOf,
  resolveFeel,
  type Element,
  type FeelParams,
  type Project,
  type Section,
  type Timing,
  type Track,
  type TrackKind,
} from '@mg/schema';
import { effectOf } from '../effects/registry';
import { staggerOrder } from './staggerOrder';

/*
 * Turns a section's tracks into start times. Pure data in, data out: the player builds GSAP
 * tweens from it, and the editor's timeline draws its bars from it.
 *
 * The timeline is a flat list of "items" in sequence order: for each element (section.sequence,
 * then document order) its in, emphasis and out tracks. A batch (tracks sharing a batchId) is
 * one item at its first member's position; a group track with "each child" stagger is one item
 * whose units are the children.
 *
 *   afterPrevious  start = previous item's end + offset
 *   withPrevious   start = previous item's start + offset
 *   exact          start = offset
 *   withNextIn     (out) start = the next in-item's start + offset; if there is none, after
 *                  everything else, but at least DEFAULT_HOLD after the element's own entrance
 *
 * Loops start when their element has entered (+ offset), or at `offset` for exact timing,
 * and are not part of the section duration.
 *
 * Viewport-triggered tracks are placed like section ones (so the timeline and the section
 * preview show them in order) and flagged `viewport`; the page runtime plays them when their
 * element scrolls into view (see viewportGroups.ts).
 *
 * `steps` are the pauses of the click-to-advance template: the start of every entrance that
 * isn't "with previous", and of every last "when next enters" exit, plus the end.
 */

/** Seconds an element stays on stage before a "with next in" out-track when it's the last one. */
export const DEFAULT_HOLD = 1;

export type FeelSource = Pick<Project, 'feels' | 'defaultFeelId'>;

export interface ScheduleEntry {
  trackId: string;
  /** Element that owns the track. */
  elementId: string;
  /** Element whose node moves: the owner, or a child for a group's "each child" stagger. */
  targetId: string;
  kind: TrackKind;
  start: number;
  duration: number;
  /** Index of the timeline item (a track, or a whole batch) this entry belongs to; -1 for loops/triggered. */
  item: number;
  /** The track waits for its element to scroll into view. */
  viewport: boolean;
}

export interface Span {
  start: number;
  end: number;
}

/** What the collapsed timeline draws per element. */
export interface ElementSpan {
  elementId: string;
  in: Span | null;
  out: Span | null;
  emphasis: Span[];
  loopStart: number | null;
}

export interface Schedule {
  /** Timeline order of animated elements. */
  order: string[];
  /** In / emphasis / out on the section timeline, sorted by start. */
  entries: ScheduleEntry[];
  /** Loops; `duration` is one cycle. */
  loops: ScheduleEntry[];
  /** Tracks started by the viewer (click / hover); `start` is 0. */
  triggered: ScheduleEntry[];
  spans: ElementSpan[];
  /** End of the last section-timeline entry. */
  duration: number;
  /** Click-to-advance stops, ascending; the last one is `duration`. Empty when duration is 0. */
  steps: number[];
}

const SEQUENCE_KINDS: readonly TrackKind[] = ['in', 'emphasis', 'out'];
const TIMELINE_KINDS = new Set<TrackKind>(['in', 'emphasis', 'out', 'loop']);

/** Viewport tracks are placed on the timeline too; the page runtime decides when they play. */
const onSectionTimeline = (t: Track) => t.trigger.type === 'section' || t.trigger.type === 'viewport';
const byViewer = (t: Track) => t.trigger.type === 'click' || t.trigger.type === 'hover';

/** Elements that have timeline tracks, in timeline order. */
export function sequenceOrder(section: Section): string[] {
  const animated = section.elements.filter((e) => e.tracks.some((t) => TIMELINE_KINDS.has(t.kind)));
  const ids = new Set(animated.map((e) => e.id));
  const order: string[] = [];
  for (const id of section.sequence) {
    if (ids.has(id) && !order.includes(id)) order.push(id);
  }
  for (const e of animated) if (!order.includes(e.id)) order.push(e.id);
  return order;
}

/** Seconds one target takes for this track. */
export function trackDuration(track: Track, element: Element, feels: FeelSource): number {
  const { def, params } = effectOf(track, element);
  const feel = resolveFeel(track.feel, feels);
  return Math.max(0, def.duration?.({ params, feel, element }) ?? feel.duration);
}

export function feelOf(track: Track, feels: FeelSource): FeelParams {
  return resolveFeel(track.feel, feels);
}

interface Unit {
  track: Track;
  owner: Element;
  target: Element;
  offset: number;
  duration: number;
}

interface Item {
  kind: TrackKind;
  timing: Timing;
  units: Unit[];
  duration: number;
  start: number;
}

export function computeSchedule(section: Section, feels: FeelSource): Schedule {
  const byId = new Map(section.elements.map((e) => [e.id, e]));
  const order = sequenceOrder(section);
  const ordered = order.map((id) => byId.get(id)!);

  /** Units for one track: itself, its batch (staggered), or its group's children (staggered). */
  const unitsFor = (track: Track, owner: Element, accept: (t: Track) => boolean): Unit[] => {
    const st = track.stagger;
    if (st?.target === 'batch' && st.batchId) {
      const members = ordered.flatMap((el) =>
        el.tracks
          .filter((t) => t.enabled && accept(t) && t.stagger?.target === 'batch' && t.stagger.batchId === st.batchId)
          .map((t) => ({ id: `${el.id}/${t.id}`, x: el.x, y: el.y, width: el.width, height: el.height, el, t })),
      );
      return staggerOrder(members, st.order, st.seed).map((m, i) => ({
        track: m.t,
        owner: m.el,
        target: m.el,
        offset: i * st.interval,
        duration: trackDuration(m.t, m.el, feels),
      }));
    }
    if (st?.target === 'children' && owner.type === 'group') {
      const kids = childrenOf(section, owner.id);
      if (kids.length > 0) {
        return staggerOrder(kids, st.order, st.seed).map((kid, i) => ({
          track,
          owner,
          target: kid,
          offset: i * st.interval,
          duration: trackDuration(track, kid, feels),
        }));
      }
    }
    return [{ track, owner, target: owner, offset: 0, duration: trackDuration(track, owner, feels) }];
  };

  // ---- 1. flat item list ----
  const items: Item[] = [];
  const seenBatches = new Set<string>();
  const isNewBatch = (t: Track) => {
    const b = t.stagger?.target === 'batch' ? t.stagger.batchId : null;
    if (!b) return true;
    if (seenBatches.has(b)) return false;
    seenBatches.add(b);
    return true;
  };
  for (const el of ordered) {
    for (const kind of SEQUENCE_KINDS) {
      for (const track of el.tracks) {
        if (track.kind !== kind || !track.enabled || !onSectionTimeline(track) || !isNewBatch(track)) continue;
        const units = unitsFor(track, el, onSectionTimeline);
        items.push({ kind, timing: track.timing, units, duration: itemDuration(units), start: 0 });
      }
    }
  }

  // ---- 2. place items; "with next in" outs wait ----
  let prevStart = 0;
  let prevEnd = 0;
  const deferred: number[] = [];
  items.forEach((item, i) => {
    const { mode, offset } = item.timing;
    if (mode === 'withNextIn') {
      if (item.kind === 'out') return void deferred.push(i);
      // Only meaningful for outs; elsewhere it behaves like "after previous".
    }
    const base = mode === 'exact' ? 0 : mode === 'withPrevious' ? prevStart : prevEnd;
    item.start = Math.max(0, base + offset);
    prevStart = item.start;
    prevEnd = item.start + item.duration;
  });
  const placed = items.filter((_, i) => !deferred.includes(i));
  const contentEnd = Math.max(0, ...placed.map((it) => it.start + it.duration));
  const stepStarts: number[] = [];
  for (const item of placed) {
    if (item.kind === 'in' && item.timing.mode !== 'withPrevious' && !isViewport(item)) stepStarts.push(item.start);
  }
  for (const i of deferred) {
    const item = items[i]!;
    const next = items.slice(i + 1).find((it) => it.kind === 'in');
    if (next) {
      item.start = Math.max(0, next.start + item.timing.offset);
    } else {
      const owners = new Set(item.units.map((u) => u.owner.id));
      const ownIns = placed.filter((it) => it.kind === 'in' && it.units.some((u) => owners.has(u.owner.id)));
      const ownInEnd = Math.max(0, ...ownIns.map((it) => it.start + it.duration));
      item.start = Math.max(0, Math.max(contentEnd, ownInEnd + DEFAULT_HOLD) + item.timing.offset);
      // A last exit waits for its own click instead of following the last entrance.
      if (!isViewport(item)) stepStarts.push(item.start);
    }
  }

  const entries = items
    .flatMap((item, index) =>
      item.units.map((u) => entry(u, item.kind, item.start + u.offset, index, u.track.trigger.type === 'viewport')),
    )
    .sort((a, b) => a.start - b.start);
  const duration = Math.max(0, ...entries.map((e) => e.start + e.duration));

  // ---- 3. loops and viewer-triggered tracks ----
  const inEnd = (elementId: string) =>
    Math.max(0, ...entries.filter((e) => e.elementId === elementId && e.kind === 'in').map((e) => e.start + e.duration));
  const loops: ScheduleEntry[] = [];
  const triggered: ScheduleEntry[] = [];
  seenBatches.clear();
  for (const el of ordered) {
    for (const track of el.tracks) {
      if (!track.enabled) continue;
      if (track.kind === 'loop' && onSectionTimeline(track) && isNewBatch(track)) {
        for (const u of unitsFor(track, el, onSectionTimeline)) {
          const base = track.timing.mode === 'exact' ? 0 : inEnd(u.owner.id);
          loops.push(entry(u, 'loop', Math.max(0, base + u.track.timing.offset + u.offset)));
        }
      } else if (SEQUENCE_KINDS.includes(track.kind) && byViewer(track)) {
        for (const u of unitsFor({ ...track, stagger: track.stagger?.target === 'children' ? track.stagger : null }, el, byViewer)) {
          triggered.push(entry(u, track.kind, u.offset));
        }
      }
    }
  }

  return {
    order,
    entries,
    loops,
    triggered,
    spans: order.map((id) => spanOf(id, entries, loops)),
    duration,
    steps: stepsOf(stepStarts, duration),
  };
}

function isViewport(item: Item): boolean {
  return item.units[0]?.track.trigger.type === 'viewport';
}

function stepsOf(starts: number[], duration: number): number[] {
  if (duration <= 0) return [];
  const inside = starts.filter((t) => t > 0.0005 && t < duration - 0.0005).sort((a, b) => a - b);
  const unique = inside.filter((t, i) => i === 0 || t - inside[i - 1]! > 0.0005);
  return [...unique, duration];
}

function itemDuration(units: Unit[]): number {
  return Math.max(0, ...units.map((u) => u.offset + u.duration));
}

function entry(u: Unit, kind: TrackKind, start: number, item = -1, viewport = false): ScheduleEntry {
  return { trackId: u.track.id, elementId: u.owner.id, targetId: u.target.id, kind, start, duration: u.duration, item, viewport };
}

function spanOf(elementId: string, entries: ScheduleEntry[], loops: ScheduleEntry[]): ElementSpan {
  const mine = entries.filter((e) => e.elementId === elementId);
  const span = (kind: TrackKind): Span | null => {
    const list = mine.filter((e) => e.kind === kind);
    if (list.length === 0) return null;
    return { start: Math.min(...list.map((e) => e.start)), end: Math.max(...list.map((e) => e.start + e.duration)) };
  };
  const myLoops = loops.filter((l) => l.elementId === elementId);
  return {
    elementId,
    in: span('in'),
    out: span('out'),
    emphasis: mine.filter((e) => e.kind === 'emphasis').map((e) => ({ start: e.start, end: e.start + e.duration })),
    loopStart: myLoops.length ? Math.min(...myLoops.map((l) => l.start)) : null,
  };
}
