import { slideOffset } from '@mg/engine';
import { resolveFeel, type Element, type Project, type Section, type Track } from '@mg/schema';
import { trackPointer } from '../../lib/drag';
import { useDocument } from '../../store/documentStore';
import { editTracks, trackTarget } from '../../store/trackActions';
import { useUi } from '../../store/uiStore';

interface Marker {
  element: Element;
  track: Track;
  /** Offset of the away position from the element, stage px. */
  offset: { x: number; y: number };
}

/**
 * "In" start / "Out" end markers for slide tracks on the selection: a ghost of the element at
 * the position it slides from (in) or to (out). Dragging one sets a custom offset.
 * Shown while the Animate tab is open.
 */
export function MotionMarkers({ section, project }: { section: Section; project: Project }) {
  const zoom = useUi((s) => s.zoom);
  const panX = useUi((s) => s.panX);
  const panY = useUi((s) => s.panY);
  const selectedIds = useUi((s) => s.selectedIds);
  const tab = useUi((s) => s.inspectorTab);
  if (tab !== 'animate') return null;

  const markers: Marker[] = section.elements
    .filter((e) => selectedIds.includes(e.id))
    .flatMap((element) =>
      element.tracks
        .filter((t) => t.enabled && t.effect.id === 'slide' && (t.kind === 'in' || t.kind === 'out'))
        .map((track) => ({ element, track, offset: slideOffset(track.effect.params, resolveFeel(track.feel, project)) })),
    );

  const screen = (x: number, y: number) => ({ x: x * zoom + panX, y: y * zoom + panY });

  return (
    <div className="overlay">
      {markers.map(({ element, track, offset }) => {
        const home = screen(element.x + element.width / 2, element.y + element.height / 2);
        const away = screen(element.x + offset.x + element.width / 2, element.y + offset.y + element.height / 2);
        const w = element.width * zoom;
        const h = element.height * zoom;
        const label = track.kind === 'in' ? 'In' : 'Out';
        return (
          <div key={track.id} className="motion-marker-layer">
            <svg className="motion-marker__path">
              <line x1={home.x} y1={home.y} x2={away.x} y2={away.y} />
            </svg>
            <div
              className={`motion-marker motion-marker--${track.kind}`}
              data-testid={`marker-${track.kind}`}
              data-element-id={element.id}
              title={`${label}: drag to set where it ${track.kind === 'in' ? 'comes from' : 'goes to'}`}
              style={{
                left: away.x - w / 2,
                top: away.y - h / 2,
                width: w,
                height: h,
                transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
              }}
              onPointerDown={(e) => startMarkerDrag(e, section, element, track, offset)}
            >
              <span className="motion-marker__label">{label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function startMarkerDrag(e: React.PointerEvent, section: Section, element: Element, track: Track, start: { x: number; y: number }) {
  if (e.button !== 0) return;
  e.stopPropagation();
  e.preventDefault();
  const { zoom } = useUi.getState();
  // Batch mode moves every member's marker; "Edit this one" moves (and detaches) just this one.
  const { refs, detach } = trackTarget(section, element.id, track);
  const origin = { x: e.clientX, y: e.clientY };
  const doc = useDocument.getState();
  doc.beginGesture();
  trackPointer({
    move(ev) {
      let dx = (ev.clientX - origin.x) / zoom;
      let dy = (ev.clientY - origin.y) / zoom;
      if (ev.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      editTracks(
        refs,
        (t) => {
          t.effect.params.direction = 'custom';
          t.effect.params.dx = Math.round(start.x + dx);
          t.effect.params.dy = Math.round(start.y + dy);
        },
        { live: true, detach },
      );
    },
    up() {
      useDocument.getState().endGesture();
    },
  });
}
