import type { FeelPreset, FeelRef } from '@mg/schema';

interface Props {
  feels: readonly FeelPreset[];
  value: FeelRef;
  onPreset(id: string): void;
  /** Switch to custom numbers, starting from the current feel. */
  onCustom(): void;
}

/** Feel presets as chips (Light / Heavy / Bouncy / Smooth / saved ones) plus Custom. */
export function FeelPicker({ feels, value, onPreset, onCustom }: Props) {
  const active = value.kind === 'preset' ? value.presetId : 'custom';
  return (
    <div className="field field--stack">
      <span className="field__label">Feel</span>
      <div className="chips" role="radiogroup" aria-label="Feel" data-testid="feel-picker">
        {feels.map((f) => (
          <button
            key={f.id}
            role="radio"
            aria-checked={active === f.id}
            className={`chip ${active === f.id ? 'is-active' : ''}`}
            title={`${f.duration}s · ${f.ease}`}
            onClick={() => onPreset(f.id)}
          >
            {f.name}
          </button>
        ))}
        <button
          role="radio"
          aria-checked={active === 'custom'}
          className={`chip ${active === 'custom' ? 'is-active' : ''}`}
          onClick={() => active !== 'custom' && onCustom()}
        >
          Custom
        </button>
      </div>
    </div>
  );
}
