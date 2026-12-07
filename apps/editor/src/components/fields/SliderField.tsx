import { useDocument } from '../../store/documentStore';
import { MIXED, type Maybe } from './mixed';

interface Props {
  label: string;
  value: Maybe<number>;
  min: number;
  max: number;
  step: number;
  /** Text shown next to the slider. */
  format(value: number): string;
  /** live = while dragging (one undo step per drag). */
  onChange(value: number, live: boolean): void;
  testId?: string;
  title?: string;
}

/** A range slider; a drag is one undo step. */
export function SliderField({ label, value, min, max, step, format, onChange, testId, title }: Props) {
  const end = () => useDocument.getState().endGesture();
  return (
    <label className="field field--slider" title={title}>
      <span className="field__label">{label}</span>
      <input
        type="range"
        className="field__slider"
        data-testid={testId}
        min={min}
        max={max}
        step={step}
        value={value === MIXED ? (min + max) / 2 : value}
        onChange={(e) => {
          useDocument.getState().beginGesture();
          onChange(Number(e.target.value), true);
        }}
        onPointerUp={end}
        onKeyUp={end}
        onBlur={end}
      />
      <span className="field__readout">{value === MIXED ? '—' : format(value)}</span>
    </label>
  );
}
