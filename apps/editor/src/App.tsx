import { TopBar } from './components/TopBar/TopBar';
import { Canvas } from './components/Canvas/Canvas';
import { setMode } from './components/Canvas/canvasGeom';
import { ScrollRuler } from './components/Ruler/ScrollRuler';
import { useShortcuts } from './hooks/useShortcuts';
import { useProject } from './store/selectors';
import { useUi } from './store/uiStore';

export function App() {
  useShortcuts();
  const mode = useUi((s) => s.mode);
  const project = useProject();
  return (
    <div className={`app app--${mode}`}>
      {mode === 'edit' && <TopBar />}
      <div className="workspace">
        <Canvas />
        {mode === 'edit' && project && <ScrollRuler project={project} />}
      </div>
      {mode === 'preview' && (
        <button className="preview-exit" onClick={() => setMode('edit')} title="Back to Edit (Tab)" data-testid="toggle-edit">
          Edit <kbd>Tab</kbd>
        </button>
      )}
    </div>
  );
}
