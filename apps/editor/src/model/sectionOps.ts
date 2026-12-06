import type { Element, Section } from '@mg/schema';
import { aabb, unionRects, type Rect } from './geometry';

/*
 * Small helpers shared by the model operations. All operations mutate the section
 * they're given (the store passes an immer draft).
 */

/** Works on plain projects and immer drafts alike. */
export function findSection<S extends { id: string }>(project: { sections: S[] }, sectionId: string): S {
  const s = project.sections.find((x) => x.id === sectionId);
  if (!s) throw new Error(`Section ${sectionId} not found`);
  return s;
}

/** The section that holds an element, if any. */
export function sectionOf<S extends Section>(project: { sections: S[] }, elementId: string): S | undefined {
  return project.sections.find((s) => s.elements.some((e) => e.id === elementId));
}

export function byId(section: Section): Map<string, Element> {
  return new Map(section.elements.map((e) => [e.id, e]));
}

export function getElements(section: Section, ids: readonly string[]): Element[] {
  const map = byId(section);
  return ids.map((id) => map.get(id)).filter((e): e is Element => !!e);
}

/** Axis-aligned bounds of an element. */
export function elementBounds(el: Element): Rect {
  return aabb(el);
}

export function selectionBounds(section: Section, ids: readonly string[]): Rect | null {
  return unionRects(getElements(section, ids).map(elementBounds));
}

export function deleteElements(section: Section, ids: readonly string[]): void {
  const drop = new Set(ids);
  section.elements = section.elements.filter((e) => !drop.has(e.id));
}

/** Move elements to another section, keeping z-order, shifting y by `dy` (stage px). */
export function transferElements(from: Section, to: Section, ids: readonly string[], dy: number): void {
  const set = new Set(ids);
  const moving = from.elements.filter((e) => set.has(e.id));
  from.elements = from.elements.filter((e) => !set.has(e.id));
  for (const el of moving) el.y += dy;
  to.elements.push(...moving);
}

export type ZOrderOp = 'forward' | 'backward' | 'front' | 'back';

/** Change stacking of the selected elements, keeping their relative order. */
export function reorderZ(section: Section, ids: readonly string[], op: ZOrderOp): void {
  const set = new Set(ids);
  const list = section.elements;
  if (op === 'front' || op === 'back') {
    const picked = list.filter((e) => set.has(e.id));
    const rest = list.filter((e) => !set.has(e.id));
    section.elements = op === 'front' ? [...rest, ...picked] : [...picked, ...rest];
    return;
  }
  const out = [...list];
  if (op === 'forward') {
    for (let i = out.length - 2; i >= 0; i--) {
      if (set.has(out[i]!.id) && !set.has(out[i + 1]!.id)) [out[i], out[i + 1]] = [out[i + 1]!, out[i]!];
    }
  } else {
    for (let i = 1; i < out.length; i++) {
      if (set.has(out[i]!.id) && !set.has(out[i - 1]!.id)) [out[i], out[i - 1]] = [out[i - 1]!, out[i]!];
    }
  }
  section.elements = out;
}
