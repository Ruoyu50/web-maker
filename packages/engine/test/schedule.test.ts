import { beforeEach, describe, expect, it } from 'vitest';
import {
  FEEL_IDS,
  createGroup,
  createProject,
  createRect,
  createStagger,
  createText,
  createTrack,
  type Element,
  type Project,
  type Section,
  type Track,
  type TrackKind,
} from '@mg/schema';
import { DEFAULT_HOLD, computeSchedule, sequenceOrder, staggerOrder, viewportGroups } from '../src';

// Smooth = 0.8 s. Custom feels make the arithmetic obvious.
const custom = (duration: number) => ({ kind: 'custom' as const, duration, ease: 'none', extra: {} });

let project: Project;
let section: Section;

beforeEach(() => {
  project = createProject();
  section = project.sections[0]!;
});

function track(kind: TrackKind, patch: Partial<Track> = {}): Track {
  return { ...createTrack(kind, FEEL_IDS.smooth), feel: custom(1), ...patch };
}

function rect(x: number, tracks: Track[] = []): Element {
  const r = createRect({ x, y: 0, width: 100, height: 100 });
  r.tracks = tracks;
  section.elements.push(r);
  return r;
}

const sched = () => computeSchedule(section, project);
const startOf = (trackId: string) => sched().entries.find((e) => e.trackId === trackId)!.start;

describe('sequenceOrder', () => {
  it('uses section.sequence first, then document order; ignores unknown ids', () => {
    const a = rect(0, [track('in')]);
    rect(0); // not animated
    const c = rect(0, [track('in')]);
    const d = rect(0, [track('loop')]);
    section.sequence = ['ghost', c.id];
    expect(sequenceOrder(section)).toEqual([c.id, a.id, d.id]);
  });
});

describe('computeSchedule timing', () => {
  it('chains "after previous" and overlaps "with previous"', () => {
    const t1 = track('in');
    const t2 = track('in');
    const t3 = track('in', { timing: { mode: 'withPrevious', offset: 0.25 } });
    rect(0, [t1]);
    rect(0, [t2]);
    rect(0, [t3]);
    const s = sched();
    expect(s.entries.map((e) => e.start)).toEqual([0, 1, 1.25]);
    expect(s.duration).toBe(2.25);
  });

  it('"exact" uses the offset as absolute time; negative delays clamp at 0', () => {
    const t1 = track('in', { timing: { mode: 'exact', offset: 3 } });
    const t2 = track('in', { timing: { mode: 'afterPrevious', offset: -10 } });
    rect(0, [t1]);
    rect(0, [t2]);
    expect(startOf(t1.id)).toBe(3);
    expect(startOf(t2.id)).toBe(0);
  });

  it('respects the sequence order rather than z-order', () => {
    const t1 = track('in');
    const t2 = track('in');
    const a = rect(0, [t1]);
    const b = rect(0, [t2]);
    section.sequence = [b.id, a.id];
    expect(startOf(t2.id)).toBe(0);
    expect(startOf(t1.id)).toBe(1);
  });

  it('per element: in, then emphasis, then out', () => {
    const out = track('out', { timing: { mode: 'afterPrevious', offset: 0.5 } });
    const em = track('emphasis');
    const inn = track('in');
    rect(0, [out, em, inn]);
    expect([startOf(inn.id), startOf(em.id), startOf(out.id)]).toEqual([0, 1, 2.5]);
  });

  it('"with next in" outs leave when the next element enters', () => {
    const aIn = track('in');
    const aOut = track('out'); // default withNextIn
    const bIn = track('in', { timing: { mode: 'afterPrevious', offset: 2 } });
    rect(0, [aIn, aOut]);
    rect(0, [bIn]);
    expect(startOf(bIn.id)).toBe(3);
    expect(startOf(aOut.id)).toBe(3);
  });

  it('the last "with next in" out waits for everything else, and at least DEFAULT_HOLD', () => {
    const aIn = track('in', { timing: { mode: 'exact', offset: 0 } });
    const aOut = track('out');
    const bIn = track('in', { timing: { mode: 'exact', offset: 5 } });
    const b = rect(0, [bIn]);
    rect(0, [aIn, aOut]);
    section.sequence = [b.id];
    // a comes after b (sequence), so a has no next in → leaves after content end (b ends at 6).
    expect(startOf(aOut.id)).toBe(6);

    section.elements = [];
    section.sequence = [];
    const cIn = track('in');
    const cOut = track('out');
    rect(0, [cIn, cOut]);
    expect(startOf(cOut.id)).toBe(1 + DEFAULT_HOLD);
  });

  it('ignores disabled tracks and click / hover tracks', () => {
    const off = track('in', { enabled: false });
    const click = track('in', { trigger: { type: 'click', targetId: null } });
    const t = track('in');
    rect(0, [off]);
    rect(0, [click]);
    rect(0, [t]);
    const s = sched();
    expect(s.entries.map((e) => e.trackId)).toEqual([t.id]);
    expect(s.triggered.map((e) => e.trackId)).toEqual([click.id]);
  });

  it('loops start after their element enters and do not extend the duration', () => {
    const inn = track('in');
    const loop = track('loop', { effect: { id: 'float', params: { period: 2 } } });
    rect(0, [inn, loop]);
    const s = sched();
    expect(s.loops).toEqual([expect.objectContaining({ trackId: loop.id, start: 1, duration: 2 })]);
    expect(s.duration).toBe(1);
  });

  it('text reveals last feel duration + unit delay per extra unit', () => {
    const t = createText({ text: 'Hello big world' });
    const words = track('in', { effect: { id: 'wordReveal', params: { spread: 0.1 } } });
    const chars = track('in', { effect: { id: 'charReveal', params: { spread: 0.01 } }, timing: { mode: 'exact', offset: 0 } });
    t.tracks = [words, chars];
    section.elements.push(t);
    const s = sched();
    expect(s.entries.find((e) => e.trackId === words.id)!.duration).toBeCloseTo(1.2);
    expect(s.entries.find((e) => e.trackId === chars.id)!.duration).toBeCloseTo(1.12); // 13 chars
  });

  it('text-only effects on non-text elements fall back to fade', () => {
    const t = track('in', { effect: { id: 'charReveal', params: {} } });
    rect(0, [t]);
    expect(sched().entries[0]!.duration).toBe(1);
  });
});

describe('stagger', () => {
  it('a batch is one timeline item, staggered by order and interval', () => {
    const stagger = { ...createStagger('batch', 'b1'), order: 'leftToRight' as const, interval: 0.2 };
    const t1 = track('in', { stagger });
    const t2 = track('in', { stagger });
    const t3 = track('in', { stagger });
    const after = track('in');
    rect(300, [t1]);
    rect(100, [t2]);
    rect(200, [t3]);
    rect(0, [after]);
    const s = sched();
    expect(startOf(t2.id)).toBe(0);
    expect(startOf(t3.id)).toBeCloseTo(0.2);
    expect(startOf(t1.id)).toBeCloseTo(0.4);
    // The next item follows the whole batch.
    expect(startOf(after.id)).toBeCloseTo(1.4);
    expect(s.duration).toBeCloseTo(2.4);
  });

  it('a detached member (no stagger) plays on its own', () => {
    const stagger = { ...createStagger('batch', 'b1'), interval: 0.5 };
    const t1 = track('in', { stagger });
    const t2 = track('in', { stagger: null });
    rect(0, [t1]);
    rect(100, [t2]);
    expect(startOf(t1.id)).toBe(0);
    expect(startOf(t2.id)).toBe(1);
  });

  it('"each child" runs a group track on its children', () => {
    const g = createGroup();
    const kids = [createRect({ x: 200 }), createRect({ x: 0 })];
    for (const k of kids) k.parentId = g.id;
    const t = track('in', { stagger: { ...createStagger('children'), interval: 0.3 } });
    g.tracks = [t];
    section.elements.push(g, ...kids);
    const s = sched();
    expect(s.entries.map((e) => [e.targetId, e.start])).toEqual([
      [kids[1]!.id, 0],
      [kids[0]!.id, 0.3],
    ]);
    expect(s.spans[0]).toMatchObject({ elementId: g.id, in: { start: 0, end: 1.3 } });
  });

  it('orders center-out, edges-in, and random reproducibly', () => {
    const boxes = [0, 100, 200, 300, 400].map((x) => ({ id: String(x), x, y: 0, width: 10, height: 10 }));
    const ids = (o: Parameters<typeof staggerOrder>[1], seed = 1) => staggerOrder(boxes, o, seed).map((b) => b.id);
    expect(ids('centerOut')[0]).toBe('200');
    expect(ids('edgesIn').slice(0, 2).sort()).toEqual(['0', '400']);
    expect(ids('random', 42)).toEqual(ids('random', 42));
    expect(ids('random', 42).sort()).toEqual(boxes.map((b) => b.id).sort());
    expect(ids('rightToLeft')).toEqual(['400', '300', '200', '100', '0']);
  });
});

describe('click-to-advance steps', () => {
  it('stops at each entrance that is not "with previous", then at the end', () => {
    rect(0, [track('in')]);
    rect(0, [track('in')]);
    rect(0, [track('in', { timing: { mode: 'withPrevious', offset: 0.2 } })]);
    rect(0, [track('in')]);
    // 0–1 first, 1–2 second (+ third with it, until 2.2), 2.2–3.2 fourth.
    expect(sched().steps).toEqual([1, 2.2, 3.2]);
  });

  it('a last "when next enters" exit waits for its own step; others ride on the next entrance', () => {
    rect(0, [track('in'), track('out')]);
    rect(0, [track('in'), track('out')]);
    // a.out leaves with b.in at 1; b.out is last: after DEFAULT_HOLD, its own step.
    expect(sched().steps).toEqual([1, 2 + DEFAULT_HOLD, 3 + DEFAULT_HOLD]);
  });

  it('viewport-triggered tracks are flagged and do not make steps', () => {
    rect(0, [track('in')]);
    const b = rect(0, [track('in', { trigger: { type: 'viewport', start: 'top 60%' } })]);
    const s = sched();
    expect(s.entries.find((e) => e.elementId === b.id)).toMatchObject({ viewport: true, start: 1 });
    expect(s.steps).toEqual([2]);
    expect(computeSchedule({ ...section, elements: [] }, project).steps).toEqual([]);
  });
});

describe('viewportGroups', () => {
  it('"timeline" keeps everything on the section timeline', () => {
    rect(0, [track('in')]);
    const s = sched();
    expect(viewportGroups(section, s, 'timeline')).toEqual({ timeline: s.entries, loops: s.loops, groups: [] });
  });

  it('"viewport" groups only viewport tracks, rebased, with their element\'s loops', () => {
    const a = rect(0, [track('in')]);
    const b = rect(0, [track('in', { trigger: { type: 'viewport', start: 'top 60%' } }), track('loop', { effect: { id: 'float', params: {} } })]);
    b.y = 500;
    const split = viewportGroups(section, sched(), 'viewport');
    expect(split.timeline.map((e) => e.elementId)).toEqual([a.id]);
    expect(split.loops).toEqual([]);
    expect(split.groups).toHaveLength(1);
    expect(split.groups[0]).toMatchObject({ id: b.id, top: 500, viewportLine: '60%', entries: [{ elementId: b.id, start: 0 }] });
    // The loop starts after b's entrance: 1 s after the group plays.
    expect(split.groups[0]!.loops[0]).toMatchObject({ kind: 'loop', start: 1 });
  });

  it('"all" groups every entrance per element, keeps batches together and drops exits', () => {
    const solo = rect(0, [track('in'), track('out'), track('emphasis', { effect: { id: 'pulse', params: {} } })]);
    solo.y = 900;
    const batch = { ...createStagger('batch'), interval: 0.25 };
    const pair = [rect(0, [track('in', { stagger: batch })]), rect(300, [track('in', { stagger: batch })])];
    pair[1]!.y = 50;
    const onlyLoop = rect(0, [track('loop')]);
    onlyLoop.y = 2000;
    const split = viewportGroups(section, sched(), 'all');
    expect(split.timeline).toEqual([]);
    // Sorted by where they are on the page, top first.
    expect(split.groups.map((g) => g.elementIds)).toEqual([[pair[0]!.id, pair[1]!.id], [solo.id], [onlyLoop.id]]);
    const [pairGroup, soloGroup, loopGroup] = split.groups;
    expect(pairGroup!.top).toBe(0);
    expect(pairGroup!.entries.map((e) => e.start)).toEqual([0, 0.25]);
    expect(soloGroup!.entries.map((e) => [e.kind, e.start])).toEqual([['in', 0], ['emphasis', 1]]);
    expect(soloGroup!.viewportLine).toBe('80%');
    expect(loopGroup).toMatchObject({ entries: [], loops: [{ start: 0 }] });
  });
});
