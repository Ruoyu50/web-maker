import { ancestorsOf, isEffectivelyHidden, isEffectivelyLocked, type Element, type Section } from '@mg/schema';
import { ELEMENT_ID_ATTR } from '@mg/engine';
import { intersects, type Rect } from '../../model/geometry';
import { elementBounds } from '../../model/sectionOps';

/** Element id under a DOM event target (the deepest rendered element), if any. */
export function elementIdAt(target: EventTarget | null): string | null {
  const node = target instanceof globalThis.Element ? target.closest(`[${ELEMENT_ID_ATTR}]`) : null;
  return node?.getAttribute(ELEMENT_ID_ATTR) ?? null;
}

/**
 * Which element a click selects, Figma-style: the top-level item, unless the current
 * selection is inside a group, then siblings at that level. `deep` (Cmd/Ctrl) picks the leaf.
 */
export function resolveClickTarget(
  section: Section,
  leafId: string,
  selectedIds: readonly string[],
  deep: boolean,
): string | null {
  const leaf = section.elements.find((e) => e.id === leafId);
  if (!leaf) return null;
  if (deep) return leaf.id;
  const chain: Element[] = [leaf, ...ancestorsOf(section, leaf.id)];
  const scopes = new Set(
    selectedIds
      .map((id) => section.elements.find((e) => e.id === id)?.parentId)
      .filter((p): p is string => !!p),
  );
  for (const el of chain) if (el.parentId && scopes.has(el.parentId)) return el.id;
  return chain[chain.length - 1]!.id;
}

/** Double-click on a selected group enters it: returns the child of that group under the pointer. */
export function enterGroupTarget(section: Section, leafId: string, selectedIds: readonly string[]): string | null {
  const leaf = section.elements.find((e) => e.id === leafId);
  if (!leaf) return null;
  const chain = [leaf, ...ancestorsOf(section, leaf.id)];
  const group = chain.find((el) => el.type === 'group' && selectedIds.includes(el.id));
  if (!group) return null;
  return chain.find((el) => el.parentId === group.id)?.id ?? null;
}

/** Top-level, unlocked, visible elements whose bounds touch the marquee. */
export function marqueeHits(section: Section, marquee: Rect): string[] {
  return section.elements
    .filter((e) => e.parentId === null)
    .filter((e) => !isEffectivelyLocked(section, e) && !isEffectivelyHidden(section, e))
    .filter((e) => intersects(elementBounds(e), marquee))
    .map((e) => e.id);
}
