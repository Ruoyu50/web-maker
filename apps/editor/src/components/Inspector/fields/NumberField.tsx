import { useState } from 'react';
import { trackPointer } from '../../../lib/drag';
import { useDocument } from '../../../store/documentStore';
import { MIXED, type Maybe } from '../mixed';

interface Props {
  label: string;
  value: Maybe<number>;
  /**
   * `update` maps each element's old value to its new one, so typing sets an absolute value
   * and scrubbing offsets every element (works on Mixed too). `live` = part of a scrub gesture.
   */
  onChange(update: (old: number) => number, live: boolean): void;
  step?: number;
  min?: number;
  max?: number;
  /** Display multiplier, e.g. 100 to show opacity 0..1 as percent. */
  scale?: number;
  suffix?: string;
  testId?: string;
}

const clamp = (v: number, min = -Infinity, max = Infinity) => Math.min(max, Math.max(min, v));
const fmt = (v: number) => String(Math.round(v * 100) / 100);

/** Number input with a draggable label for scrubbing (Shift = ×10). */
export function NumberField({ label, value, onChange, step = 1, min, max, scale = 1, suffix, testId }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value === MIXED ? '' : fmt(value * scale);

  const commit = () => {
    if (draft === null) return;
    const n = Number(draft.replace(',', '.'));
    setDraft(null);
    // Leaving the field without typing changes nothing (e.g. doesn't turn a preset feel custom).
    if (draft === shown) return;
    if (draft.trim() !== '' && Number.isFinite(n)) onChange(() => clamp(n / scale, min, max), false);
  };

  const onScrubStart = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    let started = false;
    trackPointer({
      move(ev) {
        const dx = ev.clientX - startX;
        if (!started) {
          if (Math.abs(dx) < 2) return;
          started = true;
          useDocument.getState().beginGesture();
        }
        const delta = (dx * step * (ev.shiftKey ? 10 : 1)) / scale;
        onChange((old) => clamp(Math.round((old + delta) * 100) / 100, min, max), true);
      },
      up() {
        if (started) useDocument.getState().endGesture();
      },
    });
  };

  return (
    <label className="field field--number" data-testid={testId}>
      <span className="field__label field__label--scrub" onPointerDown={onScrubStart} title="Drag to adjust">
        {label}
      </span>
      <input
        className="field__input"
        inputMode="decimal"
        value={draft ?? shown}
        placeholder={value === MIXED ? 'Mixed' : undefined}
        onFocus={(e) => {
          setDraft(shown);
          const input = e.target;
          // select() focuses in Chromium: only if the field still has focus a frame later.
          requestAnimationFrame(() => input === document.activeElement && input.select());
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setDraft(null);
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const d = ((e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)) / scale;
            onChange((old) => clamp(old + d, min, max), false);
            setDraft(null);
          }
        }}
      />
      {suffix && <span className="field__suffix">{suffix}</span>}
    </label>
  );
}
