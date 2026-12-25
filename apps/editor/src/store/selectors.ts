import type { Element, Phase, Project, Section } from '@mg/schema';
import type { Part } from '../model/transform';
import { useDocument } from './documentStore';
import { useUi, type GhostRef, type UiState } from './uiStore';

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

/** The selected ghosts that exist in the current section. */
export function selectedGhosts(section: Section | null, ghosts: readonly GhostRef[]): { el: Element; phase: Phase }[] {
  return ghosts.flatMap(({ id, phase }) => {
    const el = section?.elements.find((e) => e.id === id);
    return el?.[phase] ? [{ el, phase }] : [];
  });
}

/** Everything selected in the current section. */
export function selectedParts(section: Section): Part[] {
  const { selectedIds, ghosts } = useUi.getState();
  return [
    ...selectedElements(section, selectedIds).map((el): Part => ({ id: el.id, phase: 'home' })),
    ...selectedGhosts(section, ghosts).map(({ el, phase }): Part => ({ id: el.id, phase })),
  ];
}

/** Elements with anything selected: the element itself or one of its ghosts. */
export const ownerIds = (s: Pick<UiState, 'selectedIds' | 'ghosts'>): string[] => [...new Set([...s.selectedIds, ...s.ghosts.map((g) => g.id)])];

/**
 * The element whose ghosts show faintly because the pointer is on it or one of its dots. None while
 * anything is being dragged, drawn or typed, nor when its ghosts are on show anyway.
 */
export function hintId(s: UiState): string | null {
  const busy = s.dragging || s.marquee || s.drawRect || s.editingTextId || s.tool !== 'move' || s.mode !== 'edit';
  return busy || !s.hoveredId || shownIds(s).includes(s.hoveredId) ? null : s.hoveredId;
}

/** Elements whose ghosts are on show. */
export const shownIds = (s: Pick<UiState, 'selectedIds' | 'ghosts' | 'marquee'>): string[] => [...new Set([...ownerIds(s), ...(s.marquee?.shown ?? [])])];
