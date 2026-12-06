import { useEffect, useRef } from 'react';
import { useDocument } from '../../store/documentStore';
import { MIXED, type Maybe } from './mixed';

interface Props {
  label: string;
  value: Maybe<string>;
  palette: readonly string[];
  /** live = continuous change from the native picker (one undo step until it closes). */
  onChange(value: string, live: boolean): void;
  testId?: string;
}

/** Hex for the native picker (it only accepts #rrggbb). */
function toHex(css: string): string {
  if (/^#[0-9a-f]{6}$/i.test(css)) return css;
  if (/^#[0-9a-f]{3}$/i.test(css)) return `#${[...css.slice(1)].map((c) => c + c).join('')}`;
  return '#000000';
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The page palette as swatches, plus a custom color. */
export function ColorField({ label, value, palette, onChange, testId }: Props) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const current = value === MIXED ? null : value;
  const custom = current !== null && !palette.some((c) => same(c, current));

  // The native picker fires `input` continuously and `change` when it closes.
  useEffect(() => {
    const input = pickerRef.current;
    if (!input) return;
    const end = () => useDocument.getState().endGesture();
    input.addEventListener('change', end);
    input.addEventListener('blur', end);
    return () => {
      input.removeEventListener('change', end);
      input.removeEventListener('blur', end);
    };
  }, []);

  return (
    <div className="field field--color" data-testid={testId}>
      <span className="field__label">{label}</span>
      <div className="swatches">
        {palette.map((c) => (
          <button
            key={c}
            className={`swatch ${current && same(c, current) ? 'swatch--on' : ''}`}
            style={{ background: c }}
            title={c}
            aria-label={`${label} ${c}`}
            onClick={() => onChange(c, false)}
          />
        ))}
        <label className={`swatch swatch--custom ${custom ? 'swatch--on' : ''}`} title="Custom color" style={custom ? { background: current! } : undefined}>
          <input
            ref={pickerRef}
            type="color"
            aria-label={`${label} custom color`}
            value={toHex(current ?? '#000000')}
            onChange={(e) => {
              useDocument.getState().beginGesture();
              onChange(e.target.value.toUpperCase(), true);
            }}
          />
        </label>
      </div>
    </div>
  );
}
