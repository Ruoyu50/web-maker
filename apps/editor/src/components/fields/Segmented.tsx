import { MIXED, type Maybe } from './mixed';

interface Props<T extends string> {
  label: string;
  value: Maybe<T>;
  options: readonly { value: T; label: string; title?: string }[];
  onChange(value: T): void;
  testId?: string;
}

/** A row of mutually exclusive buttons. */
export function Segmented<T extends string>({ label, value, options, onChange, testId }: Props<T>) {
  return (
    <div className="field field--segmented" data-testid={testId}>
      <span className="field__label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            role="radio"
            aria-checked={value !== MIXED && value === o.value}
            className={`segmented__btn ${value !== MIXED && value === o.value ? 'segmented__btn--on' : ''}`}
            title={o.title}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
