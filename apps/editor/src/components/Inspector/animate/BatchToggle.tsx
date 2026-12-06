import type { TrackCard } from '../../../model/tracks';
import { setBatchSingle } from '../../../store/trackActions';

interface Props {
  card: TrackCard & { batchId: string };
  /** Member track edited alone, or undefined in batch mode. */
  singleId: string | undefined;
  selectedIds: readonly string[];
}

/** "Edit as batch / Edit this one" for tracks created together on several elements. */
export function BatchToggle({ card, singleId, selectedIds }: Props) {
  const firstSelected = card.members.find((m) => selectedIds.includes(m.element.id)) ?? card.members[0]!;
  return (
    <div className="batch-toggle" data-testid="batch-toggle">
      <div className="segmented">
        <button className={!singleId ? 'is-active' : ''} onClick={() => setBatchSingle(card.batchId, null)}>
          Edit as batch
        </button>
        <button className={singleId ? 'is-active' : ''} onClick={() => setBatchSingle(card.batchId, firstSelected.track.id)}>
          Edit this one
        </button>
      </div>
      {singleId && (
        <>
          <select
            className="field__input"
            aria-label="Member to edit"
            value={singleId}
            onChange={(e) => setBatchSingle(card.batchId, e.target.value)}
          >
            {card.members.map((m) => (
              <option key={m.track.id} value={m.track.id}>
                {m.element.name}
              </option>
            ))}
          </select>
          <p className="hint">Changes apply to this element only and take it out of the batch.</p>
        </>
      )}
    </div>
  );
}
