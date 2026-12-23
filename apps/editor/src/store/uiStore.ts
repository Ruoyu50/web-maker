import { create } from 'zustand';
import type { Phase } from '@mg/schema';
import type { Rect } from '../model/geometry';

export type Tool = 'move' | 'rect' | 'ellipse' | 'text';
export type Mode = 'edit' | 'preview';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Snap guide lines in one section's stage coordinates. */
export interface Guides {
  sectionId: string;
  xs: number[];
  ys: number[];
}

/** A live rectangle (marquee or shape being drawn) in one section's stage coordinates. */
export interface SectionRect {
  sectionId: string;
  rect: Rect;
}

/** Editor state that is NOT part of the document and is not undoable. */
export interface UiState {
  mode: Mode;
  /** The section new elements go into and whose elements are selected. */
  sectionId: string | null;
  /** The section itself is selected (its settings panel is open). */
  sectionSelected: boolean;
  selectedIds: string[];
  hoveredId: string | null;
  tool: Tool;
  editingTextId: string | null;
  /** Elements are being dragged: hide the floating panel. */
  dragging: boolean;
  pagePanelOpen: boolean;
  /** The list of pages is open. */
  pagesOpen: boolean;
  /** Another page is being opened or deleted: editing is blocked for that moment. */
  switching: boolean;
  /**
   * The selected element's Enter or Leave ghost is selected instead of the element itself (one
   * element only; see `activeGhost`). Any change of the selection ends it.
   */
  ghost: Phase | null;
  /** Preview shows section boundaries and the scroll ruler (G). Off by default; kept for the session. */
  previewGuides: boolean;
  /** A short message in the top bar, e.g. the size of an export. */
  notice: string | null;
  /** Something went wrong with a page. Shown until dismissed or the next page operation. */
  problem: string | null;
  saveStatus: SaveStatus;
  marquee: SectionRect | null;
  drawRect: SectionRect | null;
  guides: Guides | null;

  select(ids: string[], sectionId?: string): void;
  toggleSelect(id: string): void;
  set(partial: Partial<UiState>): void;
}

export const useUi = create<UiState>()((set) => ({
  mode: 'edit',
  sectionId: null,
  sectionSelected: false,
  selectedIds: [],
  hoveredId: null,
  tool: 'move',
  editingTextId: null,
  dragging: false,
  pagePanelOpen: false,
  pagesOpen: false,
  switching: false,
  ghost: null,
  previewGuides: false,
  notice: null,
  problem: null,
  saveStatus: 'idle',
  marquee: null,
  drawRect: null,
  guides: null,

  select: (ids, sectionId) =>
    set((s) => ({
      selectedIds: [...new Set(ids)],
      sectionId: sectionId ?? s.sectionId,
      sectionSelected: false,
      ghost: null,
    })),
  toggleSelect: (id) =>
    set((s) => ({
      sectionSelected: false,
      ghost: null,
      selectedIds: s.selectedIds.includes(id) ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id],
    })),
  set: (partial) => set('selectedIds' in partial ? { ghost: null, ...partial } : partial),
}));
