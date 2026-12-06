import type { Draft } from 'immer';
import type { Element, TextElement, TextStyle, Tokens } from '@mg/schema';
import { useDocument } from '../../../store/documentStore';
import { ColorField } from '../fields/ColorField';
import { NumberField } from '../fields/NumberField';
import { SelectField } from '../fields/SelectField';
import { MIXED, applyToSelection, shared, type Maybe } from '../mixed';

interface Props {
  elements: Element[];
  ids: string[];
  tokens: Tokens;
}

const WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => ({ value: w, label: String(w) }));
const SYSTEM_FONTS = ['system-ui', 'Helvetica Neue', 'Georgia', 'Times New Roman', 'Courier New'];

export function TextSection({ elements, ids, tokens }: Props) {
  const texts = elements as TextElement[];
  const set = (fn: (style: Draft<TextStyle>) => void, live = false) =>
    applyToSelection(ids, (el) => {
      if (el.type === 'text') fn(el.style);
    }, live);
  const num = (key: 'fontSize' | 'lineHeight' | 'letterSpacing') => ({
    value: shared(texts, (e) => e.style[key]) as Maybe<number>,
    onChange: (update: (old: number) => number, live: boolean) =>
      set((s) => {
        s[key] = update(s[key]);
      }, live),
  });

  // Font options: tokens first ("token:<id>"), then a few system families.
  const fontValue = shared(texts, (e) => e.style.fontFamily);
  const fontKey = fontValue === MIXED ? MIXED : typeof fontValue === 'string' ? fontValue : `token:${fontValue.token}`;
  const fontOptions = [
    ...tokens.fonts.map((f) => ({ value: `token:${f.id}`, label: `${f.name} (${f.family})` })),
    ...SYSTEM_FONTS.map((f) => ({ value: f, label: f })),
  ];
  const content = shared(texts, (e) => e.style.text);

  return (
    <div className="inspector-section">
      <h3 className="inspector-section__title">Text</h3>
      <textarea
        className="field__textarea"
        data-testid="field-text"
        value={content === MIXED ? '' : content}
        placeholder={content === MIXED ? 'Mixed' : undefined}
        rows={2}
        onFocus={() => useDocument.getState().beginGesture()}
        onBlur={() => useDocument.getState().endGesture()}
        onChange={(e) =>
          set((s) => {
            s.text = e.target.value;
          }, true)
        }
      />
      <SelectField
        label="Font"
        value={fontKey}
        options={fontOptions}
        onChange={(v) =>
          set((s) => {
            s.fontFamily = v.startsWith('token:') ? { token: v.slice(6) } : v;
          })
        }
      />
      <div className="field-grid">
        <NumberField label="Size" min={1} {...num('fontSize')} testId="field-font-size" />
        <SelectField
          label="Weight"
          value={shared(texts, (e) => e.style.fontWeight)}
          options={WEIGHTS}
          onChange={(v) =>
            set((s) => {
              s.fontWeight = v;
            })
          }
        />
        <NumberField label="Line" step={0.05} min={0.5} {...num('lineHeight')} />
        <NumberField label="Spacing" step={0.5} {...num('letterSpacing')} />
      </div>
      <ColorField
        label="Color"
        value={shared(texts, (e) => e.style.color)}
        tokens={tokens}
        onChange={(v, live) =>
          set((s) => {
            s.color = v;
          }, live)
        }
      />
      <div className="segmented" role="group" aria-label="Text align">
        {(['left', 'center', 'right'] as const).map((a) => (
          <button
            key={a}
            className={shared(texts, (e) => e.style.align) === a ? 'is-active' : ''}
            onClick={() =>
              set((s) => {
                s.align = a;
              })
            }
          >
            {a}
          </button>
        ))}
      </div>
    </div>
  );
}
