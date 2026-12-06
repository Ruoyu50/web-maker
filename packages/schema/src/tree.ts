import type { Element } from './element';
import type { Section } from './section';

/** Children of `parentId` (null = top level) in z-order, back to front. */
export function childrenOf(section: Section, parentId: string | null): Element[] {
  return section.elements.filter((e) => e.parentId === parentId);
}

/** All descendants of `id`, depth-first. */
export function descendantsOf(section: Section, id: string): Element[] {
  const out: Element[] = [];
  const visit = (pid: string) => {
    for (const child of childrenOf(section, pid)) {
      out.push(child);
      visit(child.id);
    }
  };
  visit(id);
  return out;
}

/** Ancestor chain from the direct parent up to the top-level group. */
export function ancestorsOf(section: Section, id: string): Element[] {
  const byId = new Map(section.elements.map((e) => [e.id, e]));
  const out: Element[] = [];
  let cursor = byId.get(id)?.parentId ?? null;
  while (cursor !== null) {
    const parent = byId.get(cursor);
    if (!parent || out.includes(parent)) break;
    out.push(parent);
    cursor = parent.parentId;
  }
  return out;
}

export function isAncestor(section: Section, ancestorId: string, id: string): boolean {
  return ancestorsOf(section, id).some((a) => a.id === ancestorId);
}

/** Drop ids whose ancestor is also in the list (so a group and its child aren't both acted on). */
export function topmostIds(section: Section, ids: readonly string[]): string[] {
  const set = new Set(ids);
  return ids.filter((id) => !ancestorsOf(section, id).some((a) => set.has(a.id)));
}

/** True if the element or any ancestor is locked / hidden. */
export function isEffectivelyLocked(section: Section, el: Element): boolean {
  return el.locked || ancestorsOf(section, el.id).some((a) => a.locked);
}
export function isEffectivelyHidden(section: Section, el: Element): boolean {
  return el.hidden || ancestorsOf(section, el.id).some((a) => a.hidden);
}
