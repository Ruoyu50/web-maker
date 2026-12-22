import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { resetScroll } from './components/Canvas/canvasGeom';
import { createDexieStorage } from './storage/dexieStorage';
import { openLastProject, startAutosave } from './storage/autosave';
import { useDocument } from './store/documentStore';
import { useUi } from './store/uiStore';
import { initPages, unreadableMessage } from './store/pages';
import { startSelectionSync } from './store/sync';
import './styles/app.css';

async function boot() {
  const storage = createDexieStorage();
  const { project, unreadable, storageFailed } = await openLastProject(storage);
  useDocument.getState().load(project);
  useUi.getState().set({ sectionId: project.sections[0]!.id });
  initPages(storage, startAutosave(storage), resetScroll);
  startSelectionSync();
  if (storageFailed) useUi.getState().set({ problem: 'Couldn’t reach the pages saved in this browser. Changes you make now may not be saved.' });
  else if (unreadable.length) useUi.getState().set({ problem: unreadableMessage(unreadable) });

  if (import.meta.env.DEV) {
    // Handy in the console and used by Playwright to inspect document state.
    Object.assign(window, { __mg: { useDocument, useUi } });
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void boot();
