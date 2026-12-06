import { createId, type FeelParams, type Section, type Track, type TrackKind } from '@mg/schema';
import type { Draft } from 'immer';
import { findSection } from '../model/sectionOps';
import { currentSection } from './selectors';
import {
  addTracks,
  batchIdOf,
  batchMembers,
  detachTrack,
  moveInSequence,
  refsOf,
  removeTracks,
  shiftTiming,
  updateTracks,
  type TrackCard,
  type TrackRef,
} from '../model/tracks';
import { editSection, editSectionGesture } from './actions';
import { useDocument } from './documentStore';
import { useUi } from './uiStore';

/*
 * Animation commands used by the Animate tab, canvas markers and the timeline.
 * Like actions.ts: one undoable commit each, or part of the current gesture when `live`.
 */

export function addTrack(kind: TrackKind): TrackRef[] {
  const project = useDocument.getState().project;
  const { selectedIds } = useUi.getState();
  if (!project || selectedIds.length === 0) return [];
  let refs: TrackRef[] = [];
  editSection((s) => {
    refs = addTracks(s, selectedIds, kind, project.defaultFeelId);
  });
  return refs;
}

/**
 * Which tracks an edit on a card touches. A batch edits all members, unless it's in
 * "Edit this one" mode: then only that member, and the edit detaches it from the batch.
 */
export function cardTarget(card: TrackCard, batchSingle: Record<string, string>): { refs: TrackRef[]; detach: boolean } {
  const single = card.batchId ? batchSingle[card.batchId] : undefined;
  const member = single ? card.members.find((m) => m.track.id === single) : undefined;
  if (member) return { refs: refsOf([member]), detach: true };
  return { refs: refsOf(card.members), detach: false };
}

/**
 * Same rule for one track picked on the canvas or timeline: batch mode moves the whole batch,
 * "Edit this one" moves (and detaches) only this track.
 */
export function trackTarget(section: Section, elementId: string, track: Track): { refs: TrackRef[]; detach: boolean } {
  const batchId = batchIdOf(track);
  const self = [{ elementId, trackId: track.id }];
  if (!batchId) return { refs: self, detach: false };
  if (useUi.getState().batchSingle[batchId]) return { refs: self, detach: true };
  return { refs: refsOf(batchMembers(section, batchId)), detach: false };
}

export function editTracks(
  refs: readonly TrackRef[],
  fn: (track: Draft<Track>) => void,
  opts: { live?: boolean; detach?: boolean } = {},
): void {
  const recipe = (s: Draft<Section>) => {
    updateTracks(s, refs, fn);
    if (opts.detach) refs.forEach((r) => detachTrack(s, r));
  };
  if (opts.live) editSectionGesture(recipe);
  else editSection(recipe);
}

/** Apply an edit to a card, respecting its batch mode. */
export function editCard(card: TrackCard, fn: (track: Draft<Track>) => void, live = false): void {
  const { refs, detach } = cardTarget(card, useUi.getState().batchSingle);
  editTracks(refs, fn, { live, detach });
}

export function deleteCard(card: TrackCard): void {
  const { refs } = cardTarget(card, useUi.getState().batchSingle);
  editSection((s) => removeTracks(s, refs));
}

export function setBatchSingle(batchId: string, trackId: string | null): void {
  const next = { ...useUi.getState().batchSingle };
  if (trackId) next[batchId] = trackId;
  else delete next[batchId];
  useUi.getState().set({ batchSingle: next });
}

export function reorderTimeline(elementId: string, index: number): void {
  editSection((s) => moveInSequence(s, elementId, index));
}

/**
 * Shift timing during a timeline drag (call inside a gesture; re-applied from its start).
 * `compensate` (Alt-drag) moves by -dt, so the elements chained after this one stay put.
 */
export function shiftTimingLive(refs: readonly TrackRef[], dt: number, detach = false, compensate: readonly TrackRef[] = []): void {
  editSectionGesture((s) => {
    shiftTiming(s, refs, dt);
    shiftTiming(s, compensate, -dt);
    if (detach) refs.forEach((r) => detachTrack(s, r));
  });
}

/** Save a card's custom feel as a new preset ("My feel N") and use it, as one undo step. */
export function saveCardFeelAsPreset(card: TrackCard, feel: FeelParams): string | null {
  const { project, sectionId, batchSingle } = { ...useDocument.getState(), ...useUi.getState() };
  const section = currentSection(project, sectionId);
  if (!section) return null;
  const { refs, detach } = cardTarget(card, batchSingle);
  const id = createId('feel');
  useDocument.getState().commit((p) => {
    const n = p.feels.filter((f) => !f.builtIn).length + 1;
    p.feels.push({ id, name: `My feel ${n}`, builtIn: false, ...structuredClone(feel) });
    const s = findSection(p, section.id);
    updateTracks(s, refs, (t) => {
      t.feel = { kind: 'preset', presetId: id };
    });
    if (detach) refs.forEach((r) => detachTrack(s, r));
  });
  return id;
}
