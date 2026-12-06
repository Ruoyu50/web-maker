import { useUi } from '../../store/uiStore';
import { useCurrentSection } from '../../store/selectors';

/** Bottom timeline. Collapsed by default; bars per element arrive in M2. */
export function Timeline() {
  const open = useUi((s) => s.timelineOpen);
  const set = useUi((s) => s.set);
  const section = useCurrentSection();
  const animated = section?.elements.filter((e) => e.tracks.length > 0).length ?? 0;

  return (
    <footer className={`timeline ${open ? 'is-open' : ''}`} data-testid="timeline">
      <button className="timeline__toggle" onClick={() => set({ timelineOpen: !open })} aria-expanded={open}>
        {open ? '▾' : '▸'} Timeline
        <span className="timeline__meta">{animated} animated element{animated === 1 ? '' : 's'}</span>
      </button>
      {open && <div className="timeline__body empty-hint">In / hold / out bars for each element arrive in M2.</div>}
    </footer>
  );
}
