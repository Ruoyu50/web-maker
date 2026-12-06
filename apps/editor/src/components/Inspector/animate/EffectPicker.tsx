import { useState } from 'react';
import type { EffectDef } from '@mg/engine';
import type { EffectParamValue, FeelParams, Project, TrackKind } from '@mg/schema';
import { EffectPreview } from './EffectPreview';

interface Props {
  effects: readonly EffectDef[];
  value: string;
  kind: TrackKind;
  /** Current params and feel, so the hovered preview of the current effect matches the track. */
  params: Record<string, EffectParamValue>;
  feel: FeelParams;
  project: Project;
  onPick(id: string): void;
}

/** Effect tiles; hovering a tile plays it on a tiny stage. */
export function EffectPicker({ effects, value, kind, params, feel, project, onPick }: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  return (
    <div className="effect-picker" role="listbox" aria-label="Effect" data-testid="effect-picker">
      {effects.map((fx) => (
        <button
          key={fx.id}
          role="option"
          aria-selected={fx.id === value}
          className={`effect-tile ${fx.id === value ? 'is-active' : ''}`}
          data-testid={`effect-${fx.id}`}
          onMouseEnter={() => setHovered(fx.id)}
          onMouseLeave={() => setHovered(null)}
          onClick={() => onPick(fx.id)}
        >
          <EffectPreview
            effectId={fx.id}
            kind={kind}
            params={fx.id === value ? params : {}}
            feel={feel}
            text={!!fx.textOnly}
            project={project}
            active={hovered === fx.id}
          />
          <span className="effect-tile__label">{fx.label}</span>
        </button>
      ))}
    </div>
  );
}
