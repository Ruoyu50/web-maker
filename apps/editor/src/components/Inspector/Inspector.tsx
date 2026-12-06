import { useUi, type InspectorTab } from '../../store/uiStore';
import { DesignTab } from './DesignTab';
import { AnimateTab } from './AnimateTab';

const TABS: { id: InspectorTab; label: string }[] = [
  { id: 'design', label: 'Design' },
  { id: 'animate', label: 'Animate' },
];

export function Inspector() {
  const tab = useUi((s) => s.inspectorTab);
  const set = useUi((s) => s.set);
  return (
    <aside className="inspector" data-testid="inspector">
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`tab ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => set({ inspectorTab: t.id })}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="inspector__body">{tab === 'design' ? <DesignTab /> : <AnimateTab />}</div>
    </aside>
  );
}
