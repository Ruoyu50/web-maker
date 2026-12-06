import {
  childrenOf,
  createGroup,
  isAncestor,
  topmostIds,
  type Section,
} from '@mg/schema';
import { byId, normalizeGroups } from './sectionOps';

/**
 * Reorder `parentId`'s children: they keep the array slots they occupy,
 * filled in the new order. Other elements don't move.
 */
function writeSiblingOrder(section: Section, parentId: string | null, orderedIds: string[]): void {
  const map = byId(section);
  const slots: number[] = [];
  section.elements.forEach((e, i) => {
    if (e.parentId === parentId) slots.push(i);
  });
  slots.forEach((slot, i) => {
    section.elements[slot] = map.get(orderedIds[i]!)!;
  });
}

export type ZOrderOp = 'forward' | 'backward' | 'front' | 'back';

/** Change z-order among siblings, per parent, keeping the selection's relative order. */
export function reorderZ(section: Section, ids: readonly string[], op: ZOrderOp): void {
  const roots = topmostIds(section, ids);
  const parents = new Set(roots.map((id) => byId(section).get(id)?.parentId ?? null));
  for (const parentId of parents) {
    const siblings = childrenOf(section, parentId).map((e) => e.id);
    const moving = new Set(roots.filter((id) => siblings.includes(id)));
    let order: string[];
    if (op === 'front') order = [...siblings.filter((id) => !moving.has(id)), ...siblings.filter((id) => moving.has(id))];
    else if (op === 'back') order = [...siblings.filter((id) => moving.has(id)), ...siblings.filter((id) => !moving.has(id))];
    else {
      order = [...siblings];
      const step = op === 'forward' ? 1 : -1;
      const indices = order.map((id, i) => (moving.has(id) ? i : -1)).filter((i) => i >= 0);
      if (step === 1) indices.reverse();
      for (const i of indices) {
        const j = i + step;
        if (j < 0 || j >= order.length || moving.has(order[j]!)) continue;
        [order[i], order[j]] = [order[j]!, order[i]!];
      }
    }
    writeSiblingOrder(section, parentId, order);
  }
}

export type DropPosition = 'above' | 'below' | 'inside';

/**
 * Layer-tree drop. "above" = in front of the target, "below" = behind it (both become its
 * siblings), "inside" = front-most child of a target group. Returns false if not allowed.
 */
export function moveInTree(
  section: Section,
  ids: readonly string[],
  targetId: string,
  position: DropPosition,
): boolean {
  const map = byId(section);
  const target = map.get(targetId);
  if (!target) return false;
  const roots = topmostIds(section, ids).filter((id) => id !== targetId);
  if (roots.length === 0) return false;
  if (position === 'inside' && target.type !== 'group') return false;
  if (roots.some((id) => isAncestor(section, id, targetId))) return false;

  const newParent = position === 'inside' ? targetId : target.parentId;
  const moving = roots.map((id) => map.get(id)!);
  const movingSet = new Set(roots);
  const rest = section.elements.filter((e) => !movingSet.has(e.id));
  let insertAt: number;
  if (position === 'inside') insertAt = rest.length;
  else {
    const t = rest.indexOf(target);
    insertAt = position === 'above' ? t + 1 : t;
  }
  for (const el of moving) el.parentId = newParent;
  rest.splice(insertAt, 0, ...moving);
  section.elements = rest;
  normalizeGroups(section);
  return true;
}

/** Group the selection. The group takes the parent and z-slot of the front-most selected item. */
export function groupElements(section: Section, ids: readonly string[]): string | null {
  const roots = topmostIds(section, ids);
  if (roots.length === 0) return null;
  const rootSet = new Set(roots);
  const indices = section.elements.map((e, i) => (rootSet.has(e.id) ? i : -1)).filter((i) => i >= 0);
  const frontIndex = Math.max(...indices);
  const front = section.elements[frontIndex]!;
  const existing = section.elements.filter((e) => e.type === 'group').length;
  const group = createGroup({ name: `Group ${existing + 1}` });
  group.parentId = front.parentId;
  for (const el of section.elements) if (rootSet.has(el.id)) el.parentId = group.id;
  section.elements.splice(frontIndex, 0, group);
  normalizeGroups(section);
  return group.id;
}

/** Ungroup: children take the group's parent and z-slot. Returns the released children. */
export function ungroupElements(section: Section, ids: readonly string[]): string[] {
  const released: string[] = [];
  const map = byId(section);
  for (const id of ids) {
    const group = map.get(id);
    if (!group || group.type !== 'group') continue;
    const children = childrenOf(section, group.id);
    const childSet = new Set(children.map((c) => c.id));
    const rest = section.elements.filter((e) => !childSet.has(e.id) && e.id !== group.id);
    // Insert where the group was (relative to the remaining elements).
    const groupIndex = section.elements.indexOf(group);
    const before = section.elements.slice(0, groupIndex).filter((e) => !childSet.has(e.id)).length;
    for (const c of children) c.parentId = group.parentId;
    rest.splice(before, 0, ...children);
    section.elements = rest;
    released.push(...children.map((c) => c.id));
  }
  normalizeGroups(section);
  return released;
}
