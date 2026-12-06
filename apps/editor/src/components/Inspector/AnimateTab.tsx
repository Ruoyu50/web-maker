import { useSelectedElements } from '../../store/selectors';

/** Placeholder until M2: shows how many tracks the selection carries. */
export function AnimateTab() {
  const selected = useSelectedElements();
  if (selected.length === 0) return <p className="empty-hint">Select an element to animate it.</p>;
  const tracks = selected.reduce((n, e) => n + e.tracks.length, 0);
  return (
    <div className="inspector-section">
      <p className="empty-hint">
        {tracks === 0 ? 'No animation yet. New elements start without tracks.' : `${tracks} track(s) on the selection.`}
      </p>
      <p className="empty-hint">Adding tracks (in, out, emphasis, loop) arrives in M2.</p>
    </div>
  );
}
