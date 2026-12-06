import { createProject, type Project } from '@mg/schema';
import { useDocument } from '../store/documentStore';
import { useUi } from '../store/uiStore';
import type { ProjectStorage } from './types';

export const AUTOSAVE_DELAY_MS = 400;

/** Open the most recently edited project, or create one. */
export async function openLastProject(storage: ProjectStorage): Promise<Project> {
  const [latest] = await storage.list();
  if (latest) {
    try {
      const project = await storage.load(latest.id);
      if (project) return project;
    } catch (err) {
      console.error('Could not open last project, starting a new one', err);
    }
  }
  const project = createProject('Untitled');
  await storage.save(project);
  return project;
}

/**
 * Save the document shortly after every change (debounced). Waits while a gesture
 * (drag, scrub) is in progress so a drag produces one write. Returns an unsubscribe.
 */
export function startAutosave(storage: ProjectStorage, delay = AUTOSAVE_DELAY_MS): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastSaved = useDocument.getState().project;

  const flush = async () => {
    const { project, gestureBase } = useDocument.getState();
    if (!project || project === lastSaved || gestureBase) return;
    lastSaved = project;
    useUi.getState().set({ saveStatus: 'saving' });
    try {
      await storage.save({ ...project, updatedAt: Date.now() });
      useUi.getState().set({ saveStatus: 'saved' });
    } catch (err) {
      console.error('Autosave failed', err);
      lastSaved = null;
      useUi.getState().set({ saveStatus: 'error' });
    }
  };

  const unsubscribe = useDocument.subscribe((state, prev) => {
    if (state.project === prev.project && state.gestureBase === prev.gestureBase) return;
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  });
  const onHide = () => void flush();
  window.addEventListener('pagehide', onHide);
  return () => {
    unsubscribe();
    clearTimeout(timer);
    window.removeEventListener('pagehide', onHide);
  };
}
