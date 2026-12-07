import { useEffect, useRef } from 'react';
import { MIXED, type Maybe } from './mixed';

interface Props {
  label: string;
  value: Maybe<boolean>;
  onChange(value: boolean): void;
  testId?: string;
  title?: string;
}

/** A labelled checkbox. Mixed shows as indeterminate; clicking it turns it on. */
export function CheckField({ label, value, onChange, testId, title }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = value === MIXED;
  }, [value]);
  return (
    <label className="field field--check" title={title}>
      <input
        ref={ref}
        type="checkbox"
        data-testid={testId}
        checked={value === true}
        onChange={() => onChange(value !== true)}
      />
      <span>{label}</span>
    </label>
  );
}
