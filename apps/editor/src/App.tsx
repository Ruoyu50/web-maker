import { TopBar } from './components/TopBar/TopBar';
import { Canvas } from './components/Canvas/Canvas';
import { setMode } from './components/Canvas/canvasGeom';
import { useShortcuts } from './hooks/useShortcuts';
import { useUi } from './store/uiStore';

export function App() {
  useShortcuts();
  const mode = useUi((s) => s.mode);
  return (
    <div className={`app app--${mode}`}>
      {mode === 'edit' && <TopBar />}
      <Canvas />
      {mode === 'preview' && (
        <button className="preview-exit" onClick={() => setMode('edit')} title="Back to Edit (Tab)" data-testid="toggle-edit">
          Edit <kbd>Tab</kbd>
        </button>
      )}
    </div>
  );
}
