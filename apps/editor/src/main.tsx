import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createDexieStorage } from './storage/dexieStorage';
import { openLastProject, startAutosave } from './storage/autosave';
import { useDocument } from './store/documentStore';
import { useUi } from './store/uiStore';
import { startSelectionSync } from './store/sync';
import './styles/app.css';

async function boot() {
  const storage = createDexieStorage();
  const project = await openLastProject(storage);
  useDocument.getState().load(project);
  useUi.getState().set({ sectionId: project.sections[0]!.id });
  startAutosave(storage);
  startSelectionSync();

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
