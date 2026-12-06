import { useDocument } from '../../store/documentStore';
import { useUi, type Tool } from '../../store/uiStore';
import { redo, undo } from '../../store/actions';
import { openImagePicker } from '../../lib/imagePicker';
import { InlineText } from '../common/InlineText';

const TOOLS: { tool: Tool; label: string; key: string }[] = [
  { tool: 'move', label: 'Move', key: 'V' },
  { tool: 'rect', label: 'Rectangle', key: 'R' },
  { tool: 'ellipse', label: 'Ellipse', key: 'O' },
  { tool: 'text', label: 'Text', key: 'T' },
  { tool: 'hand', label: 'Hand', key: 'H' },
];

const SAVE_LABEL = { idle: '', saving: 'Saving…', saved: 'Saved', error: 'Save failed' } as const;

export function TopBar() {
  const name = useDocument((s) => s.project?.name ?? '');
  const canUndo = useDocument((s) => s.past.length > 0);
  const canRedo = useDocument((s) => s.future.length > 0);
  const tool = useUi((s) => s.tool);
  const saveStatus = useUi((s) => s.saveStatus);
  const setUi = useUi((s) => s.set);

  return (
    <header className="topbar">
      <div className="topbar__left">
        <span className="topbar__logo">MG</span>
        <InlineText
          className="topbar__name"
          value={name}
          testId="project-name"
          onCommit={(v) =>
            useDocument.getState().commit((p) => {
              p.name = v;
            })
          }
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
            aria-pressed={tool === t.tool}
            data-testid={`tool-${t.tool}`}
            onClick={() => setUi({ tool: t.tool })}
          >
            <ToolIcon tool={t.tool} />
          </button>
        ))}
        <button className="tool" title="Image (⇧⌘K)" data-testid="tool-image" onClick={openImagePicker}>
          <ToolIcon tool="image" />
        </button>
      </div>

      <div className="topbar__right">
        <button className="icon-btn" title="Undo (⌘Z)" disabled={!canUndo} onClick={undo} data-testid="undo">↶</button>
        <button className="icon-btn" title="Redo (⇧⌘Z)" disabled={!canRedo} onClick={redo} data-testid="redo">↷</button>
        <button className="btn" onClick={() => setUi({ previewOpen: true, previewMode: 'page' })} data-testid="preview">Preview</button>
        <button className="btn btn--primary" disabled title="Export arrives in M4">Export</button>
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
      return <svg {...common}><rect x="2.5" y="2.5" width="11" height="11" /></svg>;
    case 'ellipse':
      return <svg {...common}><circle cx="8" cy="8" r="5.5" /></svg>;
    case 'text':
      return <svg {...common}><path d="M3 3h10M8 3v10" /></svg>;
    case 'hand':
      return <svg {...common}><path d="M5 8V4a1 1 0 012 0v3m0-4a1 1 0 012 0v4m0-3a1 1 0 012 0v5c0 3-2 4-4 4s-3-1-4-3L3 9a1 1 0 012-1" /></svg>;
    case 'image':
      return <svg {...common}><rect x="2.5" y="3" width="11" height="10" /><path d="M3 11l3-3 3 3 2-2 2 2" /></svg>;
  }
}
