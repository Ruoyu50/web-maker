import { beforeEach, describe, expect, it } from 'vitest';
import { FEEL_IDS, createProject, type Project, type Section } from '@mg/schema';
import { computeSchedule, sequenceOrder } from '@mg/engine';
import { copyElements, pasteElements } from '../src/model/clipboard';
import {
  addTracks,
  batchIdOf,
  chainedAfter,
  detachTrack,
  moveInSequence,
  removeTracks,
  shiftTiming,
  trackCards,
  updateTracks,
} from '../src/model/tracks';
import { useDocument } from '../src/store/documentStore';
import { addTrack, cardTarget, editCard } from '../src/store/trackActions';
import { useUi } from '../src/store/uiStore';
import { grouped, rect, sectionWith } from './helpers';

const smooth = FEEL_IDS.smooth;

describe('addTracks', () => {
  it('one element gets a plain track and joins the end of the timeline', () => {
    const a = rect(0, 0);
    const b = rect(200, 0);
    const s = sectionWith(a, b);
    addTracks(s, [b.id], 'in', smooth);
    addTracks(s, [a.id], 'in', smooth);
    expect(b.tracks[0]!.stagger).toBeNull();
    // Animated b first, then a: the timeline follows the order you animated in.
    expect(s.sequence).toEqual([b.id, a.id]);
  });

  it('several elements get one batch, staggered left to right', () => {
    const els = [rect(400, 0), rect(0, 0), rect(200, 0)];
    const s = sectionWith(...els);
    addTracks(s, els.map((e) => e.id), 'in', smooth);
    const batchIds = new Set(els.map((e) => batchIdOf(e.tracks[0]!)));
    expect(batchIds.size).toBe(1);
    expect([...batchIds][0]).toBeTruthy();
    expect(els[0]!.tracks[0]!.stagger).toMatchObject({ target: 'batch', order: 'leftToRight', interval: 0.1 });
    const cards = trackCards(s, [els[0]!.id]);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.members.map((m) => m.element.id).sort()).toEqual(els.map((e) => e.id).sort());
  });

  it('only top-most elements get tracks when a group and its child are both selected', () => {
    const a = rect(0, 0);
    const s = sectionWith(a, rect(100, 0));
    const g = grouped(s, [a]);
    addTracks(s, [g.id, a.id], 'in', smooth);
    expect(g.tracks).toHaveLength(1);
    expect(a.tracks).toHaveLength(0);
  });

  it('an out-track reuses the in-effect so it leaves the way it came', () => {
    const a = rect(0, 0);
    const s = sectionWith(a);
    addTracks(s, [a.id], 'in', smooth);
    a.tracks[0]!.effect = { id: 'slide', params: { direction: 'left' } };
    addTracks(s, [a.id], 'out', smooth);
    expect(a.tracks[1]).toMatchObject({ kind: 'out', effect: { id: 'slide', params: { direction: 'left' } }, timing: { mode: 'withNextIn' } });
  });
});

describe('batch editing', () => {
  let project: Project;
  let section: Section;
  const ids = () => section.elements.map((e) => e.id);
  const live = () => useDocument.getState().project!.sections[0]!;

  beforeEach(() => {
    project = createProject();
    section = project.sections[0]!;
    section.elements.push(rect(0, 0), rect(200, 0), rect(400, 0));
    addTracks(section, ids(), 'in', smooth);
    useDocument.getState().load(project);
    useUi.getState().set({ sectionId: section.id, selectedIds: [ids()[1]!], batchSingle: {} });
  });

  const card = () => trackCards(live(), [ids()[1]!])[0]!;

  it('batch mode applies effect, feel, timing and trigger to every member', () => {
    editCard(card(), (t) => {
      t.effect = { id: 'scale', params: {} };
      t.feel = { kind: 'preset', presetId: FEEL_IDS.bouncy };
      t.timing.mode = 'withPrevious';
      t.trigger = { type: 'click', targetId: null };
    });
    for (const el of live().elements) {
      expect(el.tracks[0]).toMatchObject({
        effect: { id: 'scale' },
        feel: { presetId: FEEL_IDS.bouncy },
        timing: { mode: 'withPrevious' },
        trigger: { type: 'click' },
      });
      expect(batchIdOf(el.tracks[0]!)).not.toBeNull();
    }
  });

  it('"Edit this one" changes only that member and detaches it', () => {
    const c = card();
    const middle = c.members.find((m) => m.element.id === ids()[1])!;
    useUi.getState().set({ batchSingle: { [c.batchId!]: middle.track.id } });
    expect(cardTarget(c, useUi.getState().batchSingle)).toMatchObject({ detach: true, refs: [{ elementId: ids()[1] }] });

    editCard(c, (t) => {
      t.effect = { id: 'blurFade', params: {} };
    });
    const [a, b, d] = live().elements;
    expect(b!.tracks[0]).toMatchObject({ effect: { id: 'blurFade' }, stagger: null });
    expect(a!.tracks[0]!.effect.id).toBe('fade');
    expect(batchIdOf(a!.tracks[0]!)).toBe(batchIdOf(d!.tracks[0]!));
    // Now the detached track shows as its own card.
    expect(trackCards(live(), [ids()[1]!])).toEqual([expect.objectContaining({ batchId: null })]);
    // One undo step.
    useDocument.getState().undo();
    expect(batchIdOf(live().elements[1]!.tracks[0]!)).not.toBeNull();
  });
});

describe('through the store (immer drafts)', () => {
  it('adds an out-track that copies the in-effect', () => {
    const project = createProject();
    const a = rect(0, 0);
    project.sections[0]!.elements.push(a);
    useDocument.getState().load(project);
    useUi.getState().set({ sectionId: project.sections[0]!.id, selectedIds: [a.id] });
    addTrack('in');
    editCard(trackCards(useDocument.getState().project!.sections[0]!, [a.id])[0]!, (t) => {
      t.effect = { id: 'slide', params: { direction: 'top' } };
    });
    addTrack('out');
    const tracks = useDocument.getState().project!.sections[0]!.elements[0]!.tracks;
    expect(tracks.map((t) => [t.kind, t.effect.id, t.effect.params.direction])).toEqual([
      ['in', 'slide', 'top'],
      ['out', 'slide', 'top'],
    ]);
  });
});

describe('detach / remove', () => {
  it('a batch left with one member stops being a batch', () => {
    const a = rect(0, 0);
    const b = rect(200, 0);
    const s = sectionWith(a, b);
    addTracks(s, [a.id, b.id], 'in', smooth);
    detachTrack(s, { elementId: a.id, trackId: a.tracks[0]!.id });
    expect(a.tracks[0]!.stagger).toBeNull();
    expect(b.tracks[0]!.stagger).toBeNull();
  });

  it('removing tracks dissolves single-member batches too', () => {
    const a = rect(0, 0);
    const b = rect(200, 0);
    const s = sectionWith(a, b);
    addTracks(s, [a.id, b.id], 'in', smooth);
    removeTracks(s, [{ elementId: a.id, trackId: a.tracks[0]!.id }]);
    expect(a.tracks).toHaveLength(0);
    expect(b.tracks[0]!.stagger).toBeNull();
  });
});

describe('timeline edits', () => {
  it('moves an element in the timeline order', () => {
    const els = [rect(0, 0), rect(1, 0), rect(2, 0)];
    const s = sectionWith(...els);
    for (const e of els) addTracks(s, [e.id], 'in', smooth);
    moveInSequence(s, els[2]!.id, 0);
    expect(sequenceOrder(s)).toEqual([els[2]!.id, els[0]!.id, els[1]!.id]);
    const sched = computeSchedule(s, createProject());
    expect(sched.entries[0]!.elementId).toBe(els[2]!.id);
  });

  it('shifts timing offsets, rounded to hundredths', () => {
    const a = rect(0, 0);
    const s = sectionWith(a);
    const [ref] = addTracks(s, [a.id], 'in', smooth);
    shiftTiming(s, [ref!], 0.30000000004);
    shiftTiming(s, [ref!], -0.1);
    expect(a.tracks[0]!.timing.offset).toBe(0.2);
    updateTracks(s, [ref!], (t) => void (t.enabled = false));
    expect(a.tracks[0]!.enabled).toBe(false);
  });

  it('Alt-drag: shifting one bar and compensating the next keeps later bars in place', () => {
    const els = [rect(0, 0), rect(1, 0), rect(2, 0)];
    const s = sectionWith(...els);
    const refs = els.map((e) => addTracks(s, [e.id], 'in', smooth)[0]!);
    const starts = () => computeSchedule(s, createProject()).entries.map((e) => e.start);
    const before = starts();

    const chained = chainedAfter(s, [refs[0]!]);
    expect(chained).toEqual([refs[1]]);
    shiftTiming(s, [refs[0]!], 0.5);
    shiftTiming(s, chained, -0.5);
    expect(starts()).toEqual([before[0]! + 0.5, before[1], before[2]]);

    // Without Alt, everything chained after it follows.
    shiftTiming(s, [refs[1]!], 0.5);
    expect(starts()).toEqual([0.5, before[1]! + 0.5, before[2]! + 0.5]);
  });

  it('Alt-drag: the next element\'s whole batch compensates; "at time" neighbours need nothing', () => {
    const a = rect(0, 0);
    const pair = [rect(1, 0), rect(2, 0)];
    const c = rect(3, 0);
    const s = sectionWith(a, ...pair, c);
    const [refA] = addTracks(s, [a.id], 'in', smooth);
    const batch = addTracks(s, pair.map((e) => e.id), 'in', smooth);
    expect(chainedAfter(s, [refA!])).toEqual(batch);
    const [refC] = addTracks(s, [c.id], 'in', smooth);
    updateTracks(s, [refC!], (t) => void (t.timing = { mode: 'exact', offset: 3 }));
    expect(chainedAfter(s, batch)).toEqual([]);
  });
});

describe('paste', () => {
  it('pasted batch tracks form a new batch instead of joining the original', () => {
    const project = createProject();
    const s = project.sections[0]!;
    const a = rect(0, 0);
    const b = rect(200, 0);
    s.elements.push(a, b);
    addTracks(s, [a.id, b.id], 'in', smooth);
    const original = batchIdOf(a.tracks[0]!);
    pasteElements(project, s, copyElements(project, s, [a.id, b.id])!, { dx: 20, dy: 20 });
    const [, , a2, b2] = s.elements;
    const copied = batchIdOf(a2!.tracks[0]!);
    expect(copied).toBeTruthy();
    expect(copied).not.toBe(original);
    expect(batchIdOf(b2!.tracks[0]!)).toBe(copied);
  });
});
