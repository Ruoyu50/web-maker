import type { Element, Phase, Project, Section } from '@mg/schema';
import { useDocument } from './documentStore';
import { useUi } from './uiStore';

export function currentSection(project: Project | null, sectionId: string | null): Section | null {
  if (!project) return null;
  return project.sections.find((s) => s.id === sectionId) ?? project.sections[0] ?? null;
}

export function useProject(): Project | null {
  return useDocument((s) => s.project);
}

export function useCurrentSection(): Section | null {
  const project = useDocument((s) => s.project);
  const sectionId = useUi((s) => s.sectionId);
  return currentSection(project, sectionId);
}

/** Selected elements that exist in the current section (stale ids are ignored). */
export function selectedElements(section: Section | null, ids: readonly string[]): Element[] {
  if (!section) return [];
  const set = new Set(ids);
  return section.elements.filter((e) => set.has(e.id));
}

export function useSelectedElements(): Element[] {
  const section = useCurrentSection();
  const ids = useUi((s) => s.selectedIds);
  return selectedElements(section, ids);
}

/** The selected ghost, if there is one: the element and which of its moves. */
export function activeGhost(section: Section | null, ids: readonly string[], phase: Phase | null): { el: Element; phase: Phase } | null {
  if (!phase || ids.length !== 1) return null;
  const el = section?.elements.find((e) => e.id === ids[0]);
  return el?.[phase] ? { el, phase } : null;
}
