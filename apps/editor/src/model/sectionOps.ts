import {
  childrenOf,
  descendantsOf,
  topmostIds,
  type Element,
  type Section,
} from '@mg/schema';
import { aabb, unionRects, type Rect } from './geometry';

/**
 * Small helpers shared by the model operations. All operations mutate the section
 * they're given (the store passes an immer draft).
 */

/** Works on plain projects and immer drafts alike. */
export function findSection<S extends { id: string }>(project: { sections: S[] }, sectionId: string): S {
  const s = project.sections.find((x) => x.id === sectionId);
  if (!s) throw new Error(`Section ${sectionId} not found`);
  return s;
}

export function byId(section: Section): Map<string, Element> {
  return new Map(section.elements.map((e) => [e.id, e]));
}

export function getElements(section: Section, ids: readonly string[]): Element[] {
  const map = byId(section);
  return ids.map((id) => map.get(id)).filter((e): e is Element => !!e);
}

/** The selection's roots plus every descendant (each element once). */
export function withDescendants(section: Section, ids: readonly string[]): Element[] {
  const out = new Map<string, Element>();
  for (const el of getElements(section, topmostIds(section, ids))) {
    out.set(el.id, el);
    for (const d of descendantsOf(section, el.id)) out.set(d.id, d);
  }
  return [...out.values()];
}

/** Non-group elements among the selection and its descendants: the ones that carry geometry. */
export function leavesOf(section: Section, ids: readonly string[]): Element[] {
  return withDescendants(section, ids).filter((e) => e.type !== 'group');
}

/** Axis-aligned bounds of an element (groups use their stored, derived box). */
export function elementBounds(el: Element): Rect {
  return aabb(el);
}

export function selectionBounds(section: Section, ids: readonly string[]): Rect | null {
  return unionRects(getElements(section, ids).map(elementBounds));
}

/**
 * Groups have no geometry of their own: their box is the union of their children.
 * Recompute deepest-first and delete groups that became empty.
 */
export function normalizeGroups(section: Section): void {
  for (;;) {
    const groups = section.elements.filter((e) => e.type === 'group');
    const empty = groups.filter((g) => childrenOf(section, g.id).length === 0);
    if (empty.length === 0) break;
    const drop = new Set(empty.map((g) => g.id));
    section.elements = section.elements.filter((e) => !drop.has(e.id));
  }
  const depth = (el: Element): number => {
    let d = 0;
    const map = byId(section);
    for (let p = el.parentId; p; p = map.get(p)?.parentId ?? null) d++;
    return d;
  };
  const groups = section.elements
    .filter((e) => e.type === 'group')
    .sort((a, b) => depth(b) - depth(a));
  for (const g of groups) {
    const bounds = unionRects(childrenOf(section, g.id).map(elementBounds));
    if (!bounds) continue;
    g.x = bounds.x;
    g.y = bounds.y;
    g.width = bounds.width;
    g.height = bounds.height;
    g.rotation = 0;
  }
}

/** Remove the elements and their descendants. */
export function deleteElements(section: Section, ids: readonly string[]): void {
  const drop = new Set(withDescendants(section, ids).map((e) => e.id));
  section.elements = section.elements.filter((e) => !drop.has(e.id));
  normalizeGroups(section);
}
