import { createGroup, createRect, createSection, type Element, type Section } from '@mg/schema';

export function rect(x: number, y: number, width = 100, height = 100, name?: string): Element {
  return createRect({ x, y, width, height, name });
}

export function sectionWith(...elements: Element[]): Section {
  const s = createSection();
  s.elements.push(...elements);
  return s;
}

/** Put `children` in a new group placed right before them in z-order. */
export function grouped(section: Section, children: Element[]): Element {
  const g = createGroup();
  for (const c of children) c.parentId = g.id;
  const first = section.elements.indexOf(children[0]!);
  section.elements.splice(first, 0, g);
  return g;
}

export const names = (section: Section, parentId: string | null = null) =>
  section.elements.filter((e) => e.parentId === parentId).map((e) => e.name);
