import type { ColorValue, Element, Tokens } from '@mg/schema';
import { ColorField } from '../fields/ColorField';
import { NumberField } from '../fields/NumberField';
import { applyToSelection, shared } from '../mixed';

type Shape = Extract<Element, { type: 'rect' | 'ellipse' }>;

interface Props {
  elements: Element[];
  ids: string[];
  tokens: Tokens;
}

/** Fill / stroke for rects and ellipses; corner radius only when every item is a rect. */
export function ShapeSection({ elements, ids, tokens }: Props) {
  const shapes = elements as Shape[];
  const setColor = (key: 'fill' | 'stroke') => (value: ColorValue, live: boolean) =>
    applyToSelection(ids, (el) => {
      if (el.type === 'rect' || el.type === 'ellipse') el.style[key] = value;
    }, live);
  const allRects = shapes.every((e) => e.type === 'rect');

  return (
    <div className="inspector-section">
      <h3 className="inspector-section__title">Fill & stroke</h3>
      <ColorField label="Fill" value={shared(shapes, (e) => e.style.fill)} tokens={tokens} onChange={setColor('fill')} testId="field-fill" />
      <ColorField label="Stroke" value={shared(shapes, (e) => e.style.stroke)} tokens={tokens} onChange={setColor('stroke')} />
      <div className="field-grid">
        <NumberField
          label="Width"
          value={shared(shapes, (e) => e.style.strokeWidth)}
          min={0}
          onChange={(update, live) =>
            applyToSelection(ids, (el) => {
              if (el.type === 'rect' || el.type === 'ellipse') el.style.strokeWidth = update(el.style.strokeWidth);
            }, live)
          }
        />
        {allRects && (
          <NumberField
            label="Radius"
            value={shared(shapes, (e) => (e.type === 'rect' ? e.style.cornerRadius : 0))}
            min={0}
            onChange={(update, live) =>
              applyToSelection(ids, (el) => {
                if (el.type === 'rect') el.style.cornerRadius = update(el.style.cornerRadius);
              }, live)
            }
          />
        )}
      </div>
    </div>
  );
}
