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

/** A selected Enter or Leave ghost. */
export interface GhostRef {
  id: string;
  phase: Phase;
}

/** Editor state that is NOT part of the document and is not undoable. */
export interface UiState {
  mode: Mode;
  /** The section new elements go into and whose elements are selected. */
  sectionId: string | null;
  /** The section itself is selected (its settings panel is open). */
  sectionSelected: boolean;
  /** Elements selected themselves (where they stay). */
  selectedIds: string[];
  /** Selected Enter / Leave ghosts, on top of `selectedIds`. Setting only `selectedIds` clears them. */
  ghosts: GhostRef[];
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
  /** Preview shows section boundaries and the scroll ruler (G). Off by default; kept for the session. */
  previewGuides: boolean;
  /** A short message in the top bar, e.g. the size of an export. */
  notice: string | null;
  /** Something went wrong with a page. Shown until dismissed or the next page operation. */
  problem: string | null;
  saveStatus: SaveStatus;
  /** The rubber band. `shown`: elements whose ghosts were on show when it started; they stay on show. */
  marquee: (SectionRect & { shown: string[] }) | null;
  drawRect: SectionRect | null;
  guides: Guides | null;

  select(ids: string[], sectionId?: string, ghosts?: GhostRef[]): void;
  set(partial: Partial<UiState>): void;
}

export const useUi = create<UiState>()((set) => ({
  mode: 'edit',
  sectionId: null,
  sectionSelected: false,
  selectedIds: [],
  ghosts: [],
  hoveredId: null,
  tool: 'move',
  editingTextId: null,
  dragging: false,
  pagePanelOpen: false,
  pagesOpen: false,
  switching: false,
  previewGuides: false,
  notice: null,
  problem: null,
  saveStatus: 'idle',
  marquee: null,
  drawRect: null,
  guides: null,

  select: (ids, sectionId, ghosts = []) =>
    set((s) => ({
      selectedIds: [...new Set(ids)],
      sectionId: sectionId ?? s.sectionId,
      sectionSelected: false,
      ghosts,
    })),
  set: (partial) => set('selectedIds' in partial ? { ghosts: [], ...partial } : partial),
}));
