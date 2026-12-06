import { MIXED, type Maybe } from '../mixed';

interface Props<T extends string | number> {
  label: string;
  value: Maybe<T>;
  options: readonly { value: T; label: string }[];
  onChange(value: T): void;
  testId?: string;
}

export function SelectField<T extends string | number>({ label, value, options, onChange, testId }: Props<T>) {
  return (
    <label className="field field--select" data-testid={testId}>
      <span className="field__label">{label}</span>
      <select
        className="field__input"
        value={value === MIXED ? '' : String(value)}
        onChange={(e) => {
          const opt = options.find((o) => String(o.value) === e.target.value);
          if (opt) onChange(opt.value);
        }}
      >
        {value === MIXED && <option value="">Mixed</option>}
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
