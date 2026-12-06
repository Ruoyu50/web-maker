import type { TrackKind } from '@mg/schema';
import { trackCards } from '../../model/tracks';
import { useCurrentSection, useProject } from '../../store/selectors';
import { addTrack } from '../../store/trackActions';
import { useUi } from '../../store/uiStore';
import { KIND_LABEL, TrackCard } from './animate/TrackCard';

const ADDABLE: TrackKind[] = ['in', 'out', 'emphasis', 'loop'];

/** Tracks on the selection. Adding a track to several elements creates one staggered batch. */
export function AnimateTab() {
  const project = useProject();
  const section = useCurrentSection();
  const selectedIds = useUi((s) => s.selectedIds);
  if (!project || !section) return null;
  if (selectedIds.length === 0) return <p className="empty-hint">Select one or more elements to animate them.</p>;

  const cards = trackCards(section, selectedIds);
  return (
    <>
      <div className="inspector-section">
        <h3 className="inspector-section__title">Add track</h3>
        <div className="add-track" data-testid="add-track">
          {ADDABLE.map((kind) => (
            <button key={kind} className="btn btn--small" data-testid={`add-${kind}`} onClick={() => addTrack(kind)}>
              + {KIND_LABEL[kind]}
            </button>
          ))}
        </div>
        {selectedIds.length > 1 && <p className="hint">Adds one track to each selected element, staggered as a batch.</p>}
      </div>
      {cards.length === 0 ? (
        <p className="empty-hint">No animation yet. New elements start without tracks.</p>
      ) : (
        cards.map((card) => <TrackCard key={card.key} card={card} project={project} selectedIds={selectedIds} />)
      )}
    </>
  );
}
