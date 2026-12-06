import { create } from 'zustand';
import type { Rect } from '../model/geometry';

export type Tool = 'move' | 'rect' | 'ellipse' | 'text' | 'hand';
export type InspectorTab = 'design' | 'animate';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Editor state that is NOT part of the document and is not undoable. */
export interface UiState {
  sectionId: string | null;
  selectedIds: string[];
  hoveredId: string | null;
  tool: Tool;
  zoom: number;
  panX: number;
  panY: number;
  spaceHeld: boolean;
  inspectorTab: InspectorTab;
  timelineOpen: boolean;
  previewOpen: boolean;
  /** page: the whole project with its templates (as exported); section: the current section's timeline. */
  previewMode: 'page' | 'section';
  editingTextId: string | null;
  collapsedGroups: Record<string, boolean>;
  saveStatus: SaveStatus;
  /** Live rubber-band selection, stage coordinates. */
  marquee: Rect | null;
  /** Live box while drawing a new shape, stage coordinates. */
  drawRect: Rect | null;
  /**
   * Batches being edited one member at a time: batchId → the member track id.
   * Absent = "Edit as batch" (the default).
   */
  batchSingle: Record<string, string>;

  select(ids: string[]): void;
  toggleSelect(id: string): void;
  set(partial: Partial<UiState>): void;
}

export const useUi = create<UiState>()((set) => ({
  sectionId: null,
  selectedIds: [],
  hoveredId: null,
  tool: 'move',
  zoom: 0.5,
  panX: 0,
  panY: 0,
  spaceHeld: false,
  inspectorTab: 'design',
  timelineOpen: false,
  previewOpen: false,
  previewMode: 'page',
  editingTextId: null,
  collapsedGroups: {},
  saveStatus: 'idle',
  marquee: null,
  drawRect: null,
  batchSingle: {},

  select: (ids) => set({ selectedIds: [...new Set(ids)] }),
  toggleSelect: (id) =>
    set((s) => ({
      selectedIds: s.selectedIds.includes(id) ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id],
    })),
  set: (partial) => set(partial),
}));
