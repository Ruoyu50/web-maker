import {
  createStagger,
  createTrack,
  topmostIds,
  type Element,
  type Section,
  type Track,
  type TrackKind,
} from '@mg/schema';
import { getEffect, sequenceOrder } from '@mg/engine';
import { byId } from './sectionOps';

/*
 * Pure track operations on a Section (the store passes immer drafts).
 *
 * A batch is a set of per-element tracks sharing `stagger.batchId`, created together on a
 * multi-selection. Batch edits apply to every member; editing one member alone detaches it.
 */

export interface TrackRef {
  elementId: string;
  trackId: string;
}

export interface TrackMember {
  element: Element;
  track: Track;
}

/** What the Animate tab shows as one card: a single track, or a whole batch. */
export interface TrackCard {
  key: string;
  kind: TrackKind;
  batchId: string | null;
  /** Batch members in timeline order, or the single track. */
  members: TrackMember[];
}

export const batchIdOf = (t: Track): string | null => (t.stagger?.target === 'batch' ? t.stagger.batchId : null);

export function findTrack(section: Section, ref: TrackRef): TrackMember | null {
  const element = section.elements.find((e) => e.id === ref.elementId);
  const track = element?.tracks.find((t) => t.id === ref.trackId);
  return element && track ? { element, track } : null;
}

export function batchMembers(section: Section, batchId: string): TrackMember[] {
  const map = byId(section);
  const order = [...sequenceOrder(section), ...section.elements.map((e) => e.id)];
  const seen = new Set<string>();
  const out: TrackMember[] = [];
  for (const id of order) {
    if (seen.has(id)) continue;
    seen.add(id);
    const element = map.get(id);
    for (const track of element?.tracks ?? []) {
      if (batchIdOf(track) === batchId) out.push({ element: element!, track });
    }
  }
  return out;
}

const refOf = (m: TrackMember): TrackRef => ({ elementId: m.element.id, trackId: m.track.id });
export const refsOf = (members: readonly TrackMember[]): TrackRef[] => members.map(refOf);

const KIND_ORDER: TrackKind[] = ['in', 'emphasis', 'loop', 'out', 'scroll', 'interaction'];

/** Cards for the tracks on the selected elements; a batch appears once with all its members. */
export function trackCards(section: Section, selectedIds: readonly string[]): TrackCard[] {
  const selected = new Set(selectedIds);
  const cards = new Map<string, TrackCard>();
  for (const element of section.elements) {
    if (!selected.has(element.id)) continue;
    for (const track of element.tracks) {
      const batchId = batchIdOf(track);
      const key = batchId ? `batch:${batchId}` : `track:${track.id}`;
      if (cards.has(key)) continue;
      cards.set(key, {
        key,
        kind: track.kind,
        batchId,
        members: batchId ? batchMembers(section, batchId) : [{ element, track }],
      });
    }
  }
  return [...cards.values()].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
}

const DEFAULT_EFFECT: Partial<Record<TrackKind, string>> = { in: 'fade', emphasis: 'pulse', loop: 'breathe' };

/**
 * Add a `kind` track to each selected (top-most) element. Two or more elements get one batch,
 * staggered left to right. An out-track reuses the element's in-effect, so it leaves the way
 * it came. Newly animated elements join the end of the timeline order.
 */
export function addTracks(section: Section, ids: readonly string[], kind: TrackKind, defaultFeelId: string): TrackRef[] {
  const map = byId(section);
  const targets = topmostIds(section, ids).map((id) => map.get(id)).filter((e): e is Element => !!e);
  if (targets.length === 0) return [];
  const order = sequenceOrder(section);
  const stagger = targets.length > 1 ? createStagger('batch') : null;
  const refs = targets.map((element) => {
    const inTrack = element.tracks.find((t) => t.kind === 'in');
    const reuse = kind === 'out' && inTrack && getEffect(inTrack.effect.id)?.kinds.includes('out');
    const track = createTrack(kind, defaultFeelId, reuse ? inTrack.effect.id : DEFAULT_EFFECT[kind]);
    if (reuse) {
      // JSON copy, not structuredClone: inside the store these are immer drafts (Proxies).
      track.effect.params = JSON.parse(JSON.stringify(inTrack.effect.params));
      track.feel = JSON.parse(JSON.stringify(inTrack.feel));
    }
    track.stagger = stagger && { ...stagger };
    element.tracks.push(track);
    return { elementId: element.id, trackId: track.id };
  });
  section.sequence = [...order, ...targets.map((e) => e.id).filter((id) => !order.includes(id))];
  return refs;
}

export function updateTracks(section: Section, refs: readonly TrackRef[], fn: (track: Track, element: Element) => void): void {
  for (const ref of refs) {
    const found = findTrack(section, ref);
    if (found) fn(found.track, found.element);
  }
}

/** A batch with a single member left is no longer a batch. */
function dissolveSingletons(section: Section, batchIds: Iterable<string>): void {
  for (const batchId of batchIds) {
    const left = batchMembers(section, batchId);
    if (left.length === 1) left[0]!.track.stagger = null;
  }
}

/** Take a track out of its batch (it keeps its current values). */
export function detachTrack(section: Section, ref: TrackRef): void {
  const found = findTrack(section, ref);
  const batchId = found && batchIdOf(found.track);
  if (!found || !batchId) return;
  found.track.stagger = null;
  dissolveSingletons(section, [batchId]);
}

export function removeTracks(section: Section, refs: readonly TrackRef[]): void {
  const touched = new Set<string>();
  for (const ref of refs) {
    const el = section.elements.find((e) => e.id === ref.elementId);
    if (!el) continue;
    const t = el.tracks.find((x) => x.id === ref.trackId);
    const b = t && batchIdOf(t);
    if (b) touched.add(b);
    el.tracks = el.tracks.filter((x) => x.id !== ref.trackId);
  }
  dissolveSingletons(section, touched);
}

/** Move an element to `index` in the timeline order. */
export function moveInSequence(section: Section, elementId: string, index: number): void {
  const order = sequenceOrder(section).filter((id) => id !== elementId);
  order.splice(Math.max(0, Math.min(index, order.length)), 0, elementId);
  section.sequence = order;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Shift tracks' timing offsets (delay, or start time for "exact") by `dt` seconds. */
export function shiftTiming(section: Section, refs: readonly TrackRef[], dt: number): void {
  updateTracks(section, refs, (t) => {
    t.timing.offset = round2(t.timing.offset + dt);
  });
}

/** The track that sets when an element's bar starts on the timeline: its first in, emphasis or out. */
export function leadTrack(el: Element): Track | undefined {
  for (const kind of ['in', 'emphasis', 'out'] as const) {
    const t = el.tracks.find((x) => x.kind === kind && x.enabled);
    if (t) return t;
  }
  return undefined;
}

/**
 * The tracks chained to `moved` on the timeline: the lead track (with its whole batch) of the
 * next element in timeline order that isn't moving itself, if it starts "after / with previous".
 * Alt-dragging a bar shifts these by the opposite amount, so only the dragged bar moves.
 */
export function chainedAfter(section: Section, moved: readonly TrackRef[]): TrackRef[] {
  const order = sequenceOrder(section);
  const movedTracks = new Set(moved.map((r) => r.trackId));
  const last = Math.max(...moved.map((r) => order.indexOf(r.elementId)));
  const map = byId(section);
  for (const id of order.slice(last + 1)) {
    const lead = leadTrack(map.get(id)!);
    if (!lead || movedTracks.has(lead.id)) continue;
    if (lead.timing.mode !== 'afterPrevious' && lead.timing.mode !== 'withPrevious') return [];
    const batchId = batchIdOf(lead);
    return batchId ? refsOf(batchMembers(section, batchId)) : [{ elementId: id, trackId: lead.id }];
  }
  return [];
}
