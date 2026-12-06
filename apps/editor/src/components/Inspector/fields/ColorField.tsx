import { useEffect, useRef, useState } from 'react';
import { resolveColor, type ColorValue, type Tokens } from '@mg/schema';
import { useDocument } from '../../../store/documentStore';
import { MIXED, type Maybe } from '../mixed';

interface Props {
  label: string;
  value: Maybe<ColorValue>;
  tokens: Tokens;
  /** live = continuous change from the picker (one undo step until it closes). */
  onChange(value: ColorValue, live: boolean): void;
  testId?: string;
}

/** Hex for the native picker (it only accepts #rrggbb). */
function toHex(css: string): string {
  if (/^#[0-9a-f]{6}$/i.test(css)) return css;
  if (/^#[0-9a-f]{3}$/i.test(css)) return `#${[...css.slice(1)].map((c) => c + c).join('')}`;
  if (/^#[0-9a-f]{8}$/i.test(css)) return css.slice(0, 7);
  return '#000000';
}

/** Swatch + native picker, a text box for any CSS color, and a token menu. */
export function ColorField({ label, value, tokens, onChange, testId }: Props) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const css = value === MIXED ? null : resolveColor(value, tokens);
  const token = value !== MIXED && typeof value === 'object' ? tokens.colors.find((t) => t.id === value.token) : undefined;
  const text = value === MIXED ? '' : token ? token.name : (value as string);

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

  const commitText = () => {
    if (draft === null) return;
    const v = draft.trim();
    setDraft(null);
    if (v && v !== text) onChange(v, false);
  };

  return (
    <div className="field field--color" data-testid={testId}>
      <span className="field__label">{label}</span>
      <span className="color-swatch" style={{ background: css ?? 'repeating-linear-gradient(45deg,#666 0 4px,#444 4px 8px)' }}>
        <input
          ref={pickerRef}
          type="color"
          aria-label={`${label} color`}
          value={toHex(css ?? '#000000')}
          onChange={(e) => {
            useDocument.getState().beginGesture();
            onChange(e.target.value, true);
          }}
        />
      </span>
      <input
        className={`field__input ${token ? 'field__input--token' : ''}`}
        value={draft ?? text}
        placeholder={value === MIXED ? 'Mixed' : undefined}
        onFocus={() => setDraft(token ? (css ?? '') : text)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitText}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <select
        className="token-select"
        aria-label={`${label} token`}
        value={token?.id ?? ''}
        onChange={(e) => e.target.value && onChange({ token: e.target.value }, false)}
      >
        <option value="">◇</option>
        {tokens.colors.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name} · {t.value}
          </option>
        ))}
      </select>
    </div>
  );
}
