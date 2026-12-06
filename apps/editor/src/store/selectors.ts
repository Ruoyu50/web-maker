import type { Element, Project, Section } from '@mg/schema';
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
