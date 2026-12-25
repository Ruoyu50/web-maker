import { useDocument } from './documentStore';
import { useUi } from './uiStore';

/**
 * Keep UI state pointing at things that exist after undo/redo or deletes:
 * drop stale selection ids and fall back to the first section.
 */
export function startSelectionSync(): () => void {
  return useDocument.subscribe((state) => {
    const project = state.project;
    if (!project) return;
    const ui = useUi.getState();
    const section = project.sections.find((s) => s.id === ui.sectionId) ?? project.sections[0]!;
    const ids = new Set(section.elements.map((e) => e.id));
    const selected = ui.selectedIds.filter((id) => ids.has(id));
    const patch: Parameters<typeof ui.set>[0] = {};
    if (section.id !== ui.sectionId) {
      patch.sectionId = section.id;
      patch.sectionSelected = false;
    }
    const ghosts = ui.ghosts.filter((g) => section.elements.find((e) => e.id === g.id)?.[g.phase]);
    if (selected.length !== ui.selectedIds.length || ghosts.length !== ui.ghosts.length) {
      // When a selected Enter or Leave is gone and nothing else is selected, its element is.
      const left = selected.length || ghosts.length ? selected : [...new Set(ui.ghosts.map((g) => g.id))].filter((id) => ids.has(id));
      Object.assign(patch, { selectedIds: left, ghosts });
    }
    if (ui.editingTextId && !ids.has(ui.editingTextId)) patch.editingTextId = null;
    if (ui.hoveredId && !ids.has(ui.hoveredId)) patch.hoveredId = null;
    if (Object.keys(patch).length) ui.set(patch);
  });
}
