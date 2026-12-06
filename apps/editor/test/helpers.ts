import { createRect, createSection, type Element, type Section } from '@mg/schema';

export function rect(x: number, y: number, width = 100, height = 100, name?: string): Element {
  return createRect({ x, y, width, height, name });
}

export function sectionWith(...elements: Element[]): Section {
  const s = createSection();
  s.elements.push(...elements);
  return s;
}

export const names = (section: Section) => section.elements.map((e) => e.name);
