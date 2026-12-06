import type { Draft } from 'immer';
import type { EffectDef, Params } from '@mg/engine';
import { resolveFeel, type FeelParams, type Project, type Track } from '@mg/schema';
import { NumberField } from '../fields/NumberField';
import { SelectField } from '../fields/SelectField';
import { EaseCurve } from './EaseCurve';
import { ParamField } from './ParamField';

type Edit = (fn: (t: Draft<Track>) => void, live?: boolean) => void;

const EASES = [
  'none',
  'power1.out',
  'power2.out',
  'power3.out',
  'power4.out',
  'power2.in',
  'power2.inOut',
  'sine.out',
  'sine.inOut',
  'expo.out',
  'circ.out',
  'back.out(1.7)',
  'back.out(1.8)',
  'elastic.out(1, 0.4)',
  'bounce.out',
];

interface Props {
  track: Track;
  project: Project;
  def: EffectDef;
  params: Params;
  edit: Edit;
  onSavePreset(feel: FeelParams): void;
}

/** The numbers behind the presets: duration, ease, delay, and the effect's finer params. */
export function AdvancedFields({ track, project, def, params, edit, onSavePreset }: Props) {
  const feel = resolveFeel(track.feel, project);
  const isLoop = track.kind === 'loop';
  // Changing a number turns the feel into custom numbers, starting from the current ones.
  const setFeel = (patch: (cur: FeelParams) => Partial<FeelParams>, live = false) =>
    edit((t) => {
      const cur = resolveFeel(t.feel, project);
      t.feel = { kind: 'custom', duration: cur.duration, ease: cur.ease, extra: { ...cur.extra }, ...patch(cur) };
    }, live);
  const eases = EASES.includes(feel.ease) ? EASES : [feel.ease, ...EASES];

  return (
    <div className="advanced" data-testid="advanced">
      {!isLoop && (
        <>
          <NumberField
            label="Duration"
            value={feel.duration}
            step={0.05}
            min={0}
            suffix="s"
            testId="adv-duration"
            onChange={(update, live) => setFeel((cur) => ({ duration: update(cur.duration) }), live)}
          />
          <SelectField
            label="Ease"
            value={feel.ease}
            options={eases.map((e) => ({ value: e, label: e }))}
            testId="adv-ease"
            onChange={(ease) => setFeel(() => ({ ease }))}
          />
          <EaseCurve ease={feel.ease} />
        </>
      )}
      <NumberField
        label={track.timing.mode === 'exact' ? 'Start at' : 'Delay'}
        value={track.timing.offset}
        step={0.05}
        suffix="s"
        testId="adv-delay"
        onChange={(update, live) =>
          edit((t) => {
            t.timing.offset = update(t.timing.offset);
          }, live)
        }
      />
      {def.params
        .filter((p) => !p.basic && (p.showIf?.(params) ?? true))
        .map((p) => (
          <ParamField
            key={p.key}
            def={p}
            value={params[p.key] ?? p.default}
            onChange={(update, live) =>
              edit((t) => {
                t.effect.params[p.key] = update(t.effect.params[p.key] ?? p.default);
              }, live)
            }
          />
        ))}
      {track.feel.kind === 'custom' && !isLoop && (
        <button className="btn btn--small" data-testid="save-feel" onClick={() => onSavePreset(feel)}>
          Save feel as preset
        </button>
      )}
    </div>
  );
}
