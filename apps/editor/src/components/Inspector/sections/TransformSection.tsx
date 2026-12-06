import type { Element } from '@mg/schema';
import { setElementGeometry } from '../../../model/transform';
import { NumberField } from '../fields/NumberField';
import { applyToSelection, shared } from '../mixed';

type GeoField = 'x' | 'y' | 'width' | 'height' | 'rotation';

interface Props {
  elements: Element[];
  ids: string[];
}

export function TransformSection({ elements, ids }: Props) {
  // Groups move/scale/rotate their children, so geometry goes through setElementGeometry.
  const geo = (field: GeoField) => (update: (old: number) => number, live: boolean) =>
    applyToSelection(ids, (el, s) => setElementGeometry(s, el.id, field, update(el[field])), live);

  const num = (field: GeoField) => shared(elements, (e) => Math.round(e[field] * 100) / 100);

  return (
    <div className="inspector-section">
      <h3 className="inspector-section__title">Layout</h3>
      <div className="field-grid">
        <NumberField label="X" value={num('x')} onChange={geo('x')} testId="field-x" />
        <NumberField label="Y" value={num('y')} onChange={geo('y')} testId="field-y" />
        <NumberField label="W" value={num('width')} min={1} onChange={geo('width')} testId="field-w" />
        <NumberField label="H" value={num('height')} min={1} onChange={geo('height')} testId="field-h" />
        <NumberField label="↻" value={num('rotation')} suffix="°" onChange={geo('rotation')} testId="field-rotation" />
        <NumberField
          label="◐"
          value={shared(elements, (e) => e.opacity)}
          scale={100}
          min={0}
          max={1}
          suffix="%"
          testId="field-opacity"
          onChange={(update, live) =>
            applyToSelection(ids, (el) => {
              el.opacity = update(el.opacity);
            }, live)
          }
        />
      </div>
    </div>
  );
}
