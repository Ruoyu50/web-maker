import type { ParamDef } from '@mg/engine';
import type { EffectParamValue } from '@mg/schema';
import { NumberField } from '../fields/NumberField';
import { SelectField } from '../fields/SelectField';

interface Props {
  def: ParamDef;
  value: EffectParamValue;
  /** `update` maps the stored value to the new one (so scrubbing works); live = mid-scrub. */
  onChange(update: (old: EffectParamValue) => EffectParamValue, live: boolean): void;
}

/** A control for one effect parameter, drawn from the engine's parameter description. */
export function ParamField({ def, value, onChange }: Props) {
  const testId = `param-${def.key}`;
  if (def.type === 'select') {
    return (
      <SelectField
        label={def.label}
        value={String(value)}
        options={def.options ?? []}
        onChange={(v) => onChange(() => v, false)}
        testId={testId}
      />
    );
  }
  if (def.type === 'boolean') {
    return (
      <label className="field field--check" data-testid={testId}>
        <input type="checkbox" checked={value === true} onChange={(e) => onChange(() => e.target.checked, false)} />
        <span>{def.label}</span>
      </label>
    );
  }
  const asNumber = (v: EffectParamValue) => (typeof v === 'number' ? v : Number(def.default));
  return (
    <NumberField
      label={def.label}
      value={asNumber(value)}
      step={def.step}
      min={def.min}
      max={def.max}
      suffix={def.unit}
      onChange={(update, live) => onChange((old) => update(asNumber(old)), live)}
      testId={testId}
    />
  );
}
