import { useDocument } from '../../store/documentStore';
import { useUi, type Tool } from '../../store/uiStore';
import { addSection, redo, undo } from '../../store/actions';
import { openImagePicker } from '../../lib/imagePicker';
import { InlineText } from '../common/InlineText';
import { scrollToSection, setMode } from '../Canvas/canvasGeom';
import { PagePanel } from '../Panel/PagePanel';

const TOOLS: { tool: Tool; label: string; key: string }[] = [
  { tool: 'move', label: 'Select', key: 'V' },
  { tool: 'rect', label: 'Rectangle', key: 'R' },
  { tool: 'ellipse', label: 'Circle', key: 'O' },
  { tool: 'text', label: 'Text', key: 'T' },
];

const SAVE_LABEL = { idle: '', saving: 'Saving…', saved: 'Saved', error: 'Save failed' } as const;

export function TopBar() {
  const project = useDocument((s) => s.project);
  const canUndo = useDocument((s) => s.past.length > 0);
  const canRedo = useDocument((s) => s.future.length > 0);
  const tool = useUi((s) => s.tool);
  const saveStatus = useUi((s) => s.saveStatus);
  const pagePanelOpen = useUi((s) => s.pagePanelOpen);
  const setUi = useUi((s) => s.set);

  return (
    <header className="topbar">
      <div className="topbar__left">
        <span className="topbar__logo">MG</span>
        <InlineText
          className="topbar__name"
          value={project?.name ?? ''}
          testId="project-name"
          onCommit={(v) => useDocument.getState().commit((p) => void (p.name = v))}
        />
        <span className={`topbar__save topbar__save--${saveStatus}`} data-testid="save-status">
          {SAVE_LABEL[saveStatus]}
        </span>
      </div>

      <div className="topbar__tools" role="toolbar" aria-label="Tools">
        {TOOLS.map((t) => (
          <button
            key={t.tool}
            className={`tool ${tool === t.tool ? 'is-active' : ''}`}
            title={`${t.label} (${t.key})`}
            aria-label={t.label}
            aria-pressed={tool === t.tool}
            data-testid={`tool-${t.tool}`}
            onClick={() => setUi({ tool: t.tool })}
          >
            <ToolIcon tool={t.tool} />
          </button>
        ))}
        <button className="tool" title="Image (⇧⌘K)" aria-label="Image" data-testid="tool-image" onClick={openImagePicker}>
          <ToolIcon tool="image" />
        </button>
        <span className="topbar__sep" />
        <button
          className="btn"
          title="Add a section after the current one"
          data-testid="add-section"
          onClick={() => {
            const s = addSection();
            if (s) requestAnimationFrame(() => scrollToSection(s.id));
          }}
        >
          + Section
        </button>
      </div>

      <div className="topbar__right">
        <button className="icon-btn" title="Undo (⌘Z)" aria-label="Undo" disabled={!canUndo} onClick={undo} data-testid="undo">↶</button>
        <button className="icon-btn" title="Redo (⇧⌘Z)" aria-label="Redo" disabled={!canRedo} onClick={redo} data-testid="redo">↷</button>
        <div className="topbar__popover-host">
          <button className={`btn ${pagePanelOpen ? 'is-active' : ''}`} onClick={() => setUi({ pagePanelOpen: !pagePanelOpen })} data-testid="page-settings">
            Page
          </button>
          {pagePanelOpen && project && <PagePanel project={project} />}
        </div>
        <button className="btn btn--primary" onClick={() => setMode('preview')} title="Preview (Tab)" data-testid="toggle-preview">
          Preview <kbd>Tab</kbd>
        </button>
      </div>
    </header>
  );
}

function ToolIcon({ tool }: { tool: Tool | 'image' }) {
  const common = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 };
  switch (tool) {
    case 'move':
      return <svg {...common}><path d="M3 2l9 5-4 1-1.5 4z" fill="currentColor" stroke="none" /></svg>;
    case 'rect':
      return <svg {...common}><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" /></svg>;
    case 'ellipse':
      return <svg {...common}><circle cx="8" cy="8" r="5.5" /></svg>;
    case 'text':
      return <svg {...common}><path d="M3 3h10M8 3v10" /></svg>;
    case 'image':
      return <svg {...common}><rect x="2.5" y="3" width="11" height="10" /><path d="M3 11l3-3 3 3 2-2 2 2" /></svg>;
  }
}
