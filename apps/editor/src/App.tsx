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
  const previewGuides = useUi((s) => s.previewGuides);
  const switching = useUi((s) => s.switching);
  const problem = useUi((s) => s.problem);
  const project = useProject();
  return (
    <div className={`app app--${mode}`}>
      {mode === 'edit' && <TopBar />}
      <div className="workspace">
        <Canvas />
        {mode === 'edit' && project && <ScrollRuler project={project} />}
        {/* In Preview the ruler floats over the page, so showing it doesn't re-lay the page out. */}
        {mode === 'preview' && previewGuides && project && <ScrollRuler project={project} readOnly />}
      </div>
      {problem && (
        <div className="problem" role="alert" data-testid="problem">
          <span>{problem}</span>
          <button className="icon-btn" aria-label="Dismiss" onClick={() => useUi.getState().set({ problem: null })}>✕</button>
        </div>
      )}
      {switching && <div className="switching" />}
      {mode === 'preview' && (
        <div className={`preview-controls ${previewGuides ? 'preview-controls--guides' : ''}`}>
          <span className="preview-hint" data-testid="preview-hint">
            G: guides
          </span>
          <button className="preview-exit" onClick={() => setMode('edit')} title="Back to Edit (Tab)" data-testid="toggle-edit">
            Edit <kbd>Tab</kbd>
          </button>
        </div>
      )}
    </div>
  );
}
