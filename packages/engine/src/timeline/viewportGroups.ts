import type { Section } from '@mg/schema';
import type { Schedule, ScheduleEntry } from './schedule';

/*
 * Splits a schedule into what plays on the section timeline and what plays when it scrolls into
 * view. A "group" is everything that starts together on entering the viewport: one element's
 * entrance and emphasis, merged with every element that shares a timeline item with it (a batch
 * stays one staggered group). Group entries keep their relative timing, rebased to 0.
 *
 * - 'timeline': nothing is grouped (the editor's section preview plays everything in order).
 * - 'viewport': only viewport-triggered tracks are grouped (auto / click / scrollPinned).
 * - 'all':      every entrance and emphasis is grouped and exits are dropped (scrollTrigger
 *               template: "each element plays once on entering the viewport").
 */

export type ViewportMode = 'timeline' | 'viewport' | 'all';

/** Where an element must be, relative to the viewport, for its group to play (ScrollTrigger syntax). */
export const DEFAULT_VIEWPORT_START = 'top 80%';

export interface ViewportGroup {
  id: string;
  elementIds: string[];
  /** In / emphasis entries, `start` relative to when the group plays. */
  entries: ScheduleEntry[];
  /** Loops of the group's elements, `start` = delay after the group plays. */
  loops: ScheduleEntry[];
  /** Topmost resting edge of the group's targets, stage px: the point that has to scroll into view. */
  top: number;
  /** Viewport position, e.g. "80%": the group plays when `top` passes it. */
  viewportLine: string;
}

export interface SplitSchedule {
  /** Entries for the section timeline. */
  timeline: ScheduleEntry[];
  /** Loops that follow the section timeline. */
  loops: ScheduleEntry[];
  groups: ViewportGroup[];
}

export function viewportGroups(section: Section, schedule: Schedule, mode: ViewportMode): SplitSchedule {
  if (mode === 'timeline') return { timeline: schedule.entries, loops: schedule.loops, groups: [] };
  const all = mode === 'all';
  const grouped = (e: ScheduleEntry) => e.kind !== 'out' && (all || e.viewport);
  const picked = schedule.entries.filter(grouped);
  const timeline = all ? [] : schedule.entries.filter((e) => !grouped(e));

  // Union elements that share a timeline item (batches, a group's children).
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    const p = parent.get(id) ?? id;
    if (p === id) return id;
    const root = find(p);
    parent.set(id, root);
    return root;
  };
  const byItem = new Map<number, string[]>();
  for (const e of picked) byItem.set(e.item, [...(byItem.get(e.item) ?? []), e.elementId]);
  for (const ids of byItem.values()) for (const id of ids.slice(1)) parent.set(find(id), find(ids[0]!));

  const byId = new Map(section.elements.map((e) => [e.id, e]));
  const tracks = new Map(section.elements.flatMap((el) => el.tracks.map((t) => [t.id, t] as const)));
  const groups = new Map<string, { entries: ScheduleEntry[]; loops: ScheduleEntry[] }>();
  const groupOf = (elementId: string) => {
    const id = find(elementId);
    if (!groups.has(id)) groups.set(id, { entries: [], loops: [] });
    return groups.get(id)!;
  };
  for (const e of picked) groupOf(e.elementId).entries.push(e);

  // Loops go with their element's group; in 'all' mode an element with only a loop gets one.
  const loops: ScheduleEntry[] = [];
  for (const l of schedule.loops) {
    if (groups.has(find(l.elementId)) || all) groupOf(l.elementId).loops.push(l);
    else loops.push(l);
  }

  const result: ViewportGroup[] = [];
  for (const [id, g] of groups) {
    const start = g.entries.length ? Math.min(...g.entries.map((e) => e.start)) : Math.min(...g.loops.map((l) => l.start));
    const targets = [...g.entries, ...g.loops].map((e) => byId.get(e.targetId)).filter((el) => el !== undefined);
    const lead = g.entries[0] ? tracks.get(g.entries[0].trackId) : undefined;
    const startSpec = lead?.trigger.type === 'viewport' ? lead.trigger.start : DEFAULT_VIEWPORT_START;
    result.push({
      id,
      elementIds: [...new Set([...g.entries, ...g.loops].map((e) => e.elementId))],
      entries: g.entries.map((e) => ({ ...e, start: e.start - start })),
      loops: g.loops.map((l) => ({ ...l, start: Math.max(0, l.start - start) })),
      top: Math.min(...targets.map((el) => el.y)),
      viewportLine: startSpec.trim().split(/\s+/)[1] ?? '80%',
    });
  }
  result.sort((a, b) => a.top - b.top);
  return { timeline, loops, groups: result };
}
