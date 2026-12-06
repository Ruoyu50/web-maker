import { useState } from 'react';
import type { Element, ImageElement } from '@mg/schema';
import { NumberField } from '../fields/NumberField';
import { SelectField } from '../fields/SelectField';
import { MIXED, applyToSelection, shared } from '../mixed';

interface Props {
  elements: Element[];
  ids: string[];
}

const FITS = [
  { value: 'cover', label: 'Fill (crop)' },
  { value: 'contain', label: 'Fit' },
  { value: 'fill', label: 'Stretch' },
] as const;

export function ImageSection({ elements, ids }: Props) {
  const images = elements as ImageElement[];
  const alt = shared(images, (e) => e.alt);
  const [draftAlt, setDraftAlt] = useState<string | null>(null);

  return (
    <div className="inspector-section">
      <h3 className="inspector-section__title">Image</h3>
      <SelectField
        label="Fit"
        value={shared(images, (e) => e.style.fit)}
        options={FITS}
        onChange={(fit) =>
          applyToSelection(ids, (el) => {
            if (el.type === 'image') el.style.fit = fit;
          })
        }
      />
      <NumberField
        label="Radius"
        min={0}
        value={shared(images, (e) => e.style.cornerRadius)}
        onChange={(update, live) =>
          applyToSelection(ids, (el) => {
            if (el.type === 'image') el.style.cornerRadius = update(el.style.cornerRadius);
          }, live)
        }
      />
      <label className="field field--stack">
        <span className="field__label">Alt text</span>
        <input
          className="field__input"
          data-testid="field-alt"
          value={draftAlt ?? (alt === MIXED ? '' : alt)}
          placeholder={alt === MIXED ? 'Mixed' : 'Describe the image (empty = decorative)'}
          onFocus={() => setDraftAlt(alt === MIXED ? '' : alt)}
          onChange={(e) => setDraftAlt(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          onBlur={() => {
            const v = draftAlt;
            setDraftAlt(null);
            if (v !== null && v !== alt) {
              applyToSelection(ids, (el) => {
                if (el.type === 'image') el.alt = v;
              });
            }
          }}
        />
      </label>
    </div>
  );
}
