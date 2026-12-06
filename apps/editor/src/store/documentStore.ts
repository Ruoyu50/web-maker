import { create } from 'zustand';
import { produce, type Draft } from 'immer';
import type { Project } from '@mg/schema';

const HISTORY_LIMIT = 200;

type Recipe = (draft: Draft<Project>) => void;

export interface DocumentState {
  project: Project | null;
  past: Project[];
  future: Project[];
  /** Project before the current gesture (drag, scrub, text edit), or null. */
  gestureBase: Project | null;

  /** Replace the document and clear history (open / new project). */
  load(project: Project): void;
  /** One undoable change. Inside a gesture it joins the gesture's single step. */
  commit(recipe: Recipe): void;
  /** Start a continuous edit that ends up as ONE undo step. */
  beginGesture(): void;
  /** Re-apply the recipe to the gesture's starting state (not cumulative). */
  updateGesture(recipe: Recipe): void;
  endGesture(): void;
  cancelGesture(): void;
  /**
   * Correct derived data (e.g. a text box's height measured from the DOM) without an undo
   * step of its own. Inside a gesture it also updates the gesture's base.
   */
  amend(recipe: Recipe): void;
  undo(): void;
  redo(): void;
}

export const useDocument = create<DocumentState>()((set, get) => ({
  project: null,
  past: [],
  future: [],
  gestureBase: null,

  load(project) {
    set({ project, past: [], future: [], gestureBase: null });
  },

  commit(recipe) {
    const { project, gestureBase } = get();
    if (!project) return;
    const next = produce(project, recipe);
    if (next === project) return;
    if (gestureBase) {
      set({ project: next });
      return;
    }
    set((s) => ({ project: next, past: [...s.past, project].slice(-HISTORY_LIMIT), future: [] }));
  },

  beginGesture() {
    const { project, gestureBase } = get();
    if (project && !gestureBase) set({ gestureBase: project });
  },

  updateGesture(recipe) {
    const base = get().gestureBase;
    if (!base) return get().commit(recipe);
    set({ project: produce(base, recipe) });
  },

  endGesture() {
    const { project, gestureBase } = get();
    if (!gestureBase) return;
    if (project === gestureBase || !project) {
      set({ gestureBase: null });
      return;
    }
    set((s) => ({
      gestureBase: null,
      past: [...s.past, gestureBase].slice(-HISTORY_LIMIT),
      future: [],
    }));
  },

  cancelGesture() {
    const base = get().gestureBase;
    if (base) set({ project: base, gestureBase: null });
  },

  amend(recipe) {
    const { project, gestureBase } = get();
    if (!project) return;
    const next = produce(project, recipe);
    if (next === project) return;
    set({ project: next, gestureBase: gestureBase && produce(gestureBase, recipe) });
  },

  undo() {
    const { past, project, gestureBase } = get();
    if (gestureBase || !project || past.length === 0) return;
    set({ project: past[past.length - 1]!, past: past.slice(0, -1), future: [project, ...get().future] });
  },

  redo() {
    const { future, project, gestureBase } = get();
    if (gestureBase || !project || future.length === 0) return;
    set({ project: future[0]!, future: future.slice(1), past: [...get().past, project] });
  },
}));
