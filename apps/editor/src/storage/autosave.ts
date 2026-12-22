import { createProject, type Project } from '@mg/schema';
import { useDocument } from '../store/documentStore';
import { useUi } from '../store/uiStore';
import { nextStamp } from './stamp';
import type { ProjectStorage } from './types';

export const AUTOSAVE_DELAY_MS = 400;

export interface OpenedProject {
  project: Project;
  /** Names of more recent pages that couldn't be read. They are left in storage as they are. */
  unreadable: string[];
  /** The saved pages couldn't be listed at all. */
  storageFailed: boolean;
}

/** The most recently used page that can be read (optionally leaving one out), or null. */
export async function loadMostRecent(
  storage: ProjectStorage,
  exceptId?: string,
): Promise<{ project: Project | null; unreadable: string[] }> {
  const unreadable: string[] = [];
  for (const { id, name } of await storage.list()) {
    if (id === exceptId) continue;
    try {
      const project = await storage.load(id);
      if (project) return { project, unreadable };
    } catch (err) {
      console.error(`Could not read page "${name}"`, err);
      unreadable.push(name);
    }
  }
  return { project: null, unreadable };
}

/** Open the most recently used page, or create one. Never throws and never removes a page. */
export async function openLastProject(storage: ProjectStorage): Promise<OpenedProject> {
  let unreadable: string[] = [];
  let storageFailed = false;
  try {
    const recent = await loadMostRecent(storage);
    unreadable = recent.unreadable;
    if (recent.project) {
      // It is now the last used page, ahead of the ones that couldn't be read.
      if (unreadable.length) await storage.touch(recent.project.id, nextStamp()).catch(console.error);
      return { project: recent.project, unreadable, storageFailed };
    }
  } catch (err) {
    console.error('Could not list the saved pages', err);
    storageFailed = true;
  }
  const project = { ...createProject('Untitled'), updatedAt: nextStamp() };
  try {
    await storage.save(project);
  } catch (err) {
    console.error('Could not save the new page', err);
    storageFailed = true;
  }
  return { project, unreadable, storageFailed };
}

export interface Autosave {
  /** Save the open page now, after any save already running. False if it isn't safely stored. */
  saveNow(): Promise<boolean>;
  /** The open page has no unsaved changes. */
  isSaved(): boolean;
  /** Call right before loading another page. `stored`: it is already in storage as it is. */
  adopt(project: Project, stored: boolean): void;
  /** Cancel the pending save, wait for a running one, and don't save until `release`. */
  hold(): Promise<void>;
  release(): void;
  stop(): void;
}

/**
 * Save the document shortly after every change (debounced). Waits while a gesture
 * (drag, scrub) is in progress so a drag produces one write.
 */
export function startAutosave(storage: ProjectStorage, delay = AUTOSAVE_DELAY_MS): Autosave {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastSaved = useDocument.getState().project;
  let held = false;
  let queue: Promise<boolean> = Promise.resolve(true);

  const write = async (): Promise<boolean> => {
    const { project, gestureBase } = useDocument.getState();
    if (!project || project === lastSaved) return true;
    if (held || gestureBase) return false;
    lastSaved = project;
    useUi.getState().set({ saveStatus: 'saving' });
    try {
      await storage.save({ ...project, updatedAt: nextStamp() });
      useUi.getState().set({ saveStatus: 'saved' });
      return true;
    } catch (err) {
      console.error('Autosave failed', err);
      lastSaved = null;
      useUi.getState().set({ saveStatus: 'error' });
      return false;
    }
  };

  const saveNow = () => {
    clearTimeout(timer);
    queue = queue.then(write);
    return queue;
  };
  const schedule = () => {
    clearTimeout(timer);
    if (!held) timer = setTimeout(() => void saveNow(), delay);
  };
  const isSaved = () => useDocument.getState().project === lastSaved;

  const unsubscribe = useDocument.subscribe((state, prev) => {
    if (state.project === prev.project && state.gestureBase === prev.gestureBase) return;
    schedule();
  });
  // The page is going away: write at once instead of queueing behind a running save.
  const onHide = () => void write();
  window.addEventListener('pagehide', onHide);

  return {
    saveNow,
    isSaved,
    adopt(project, stored) {
      clearTimeout(timer);
      lastSaved = stored ? project : null;
      useUi.getState().set({ saveStatus: 'idle' });
    },
    async hold() {
      held = true;
      clearTimeout(timer);
      await queue;
    },
    release() {
      held = false;
      if (!isSaved()) schedule();
    },
    stop() {
      unsubscribe();
      clearTimeout(timer);
      window.removeEventListener('pagehide', onHide);
    },
  };
}
