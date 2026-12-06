import { useUi } from '../../store/uiStore';

interface Props {
  onFit(): void;
  onZoom(factor: number): void;
}

export function ZoomControls({ onFit, onZoom }: Props) {
  const zoom = useUi((s) => s.zoom);
  return (
    <div className="zoom-controls" onPointerDown={(e) => e.stopPropagation()}>
      <button title="Zoom out (⌘-)" onClick={() => onZoom(1 / 1.25)}>−</button>
      <button title="Zoom to fit (⇧1)" className="zoom-controls__value" onClick={onFit} data-testid="zoom-value">
        {Math.round(zoom * 100)}%
      </button>
      <button title="Zoom in (⌘+)" onClick={() => onZoom(1.25)}>+</button>
    </div>
  );
}
