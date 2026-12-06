import type { Draft } from 'immer';
import type { Timing, Track, Trigger } from '@mg/schema';
import { SelectField } from '../fields/SelectField';

type Edit = (fn: (t: Draft<Track>) => void) => void;

const TIMING: Record<string, { value: Timing['mode']; label: string }[]> = {
  default: [
    { value: 'afterPrevious', label: 'After previous' },
    { value: 'withPrevious', label: 'With previous' },
    { value: 'exact', label: 'At time' },
  ],
  out: [
    { value: 'withNextIn', label: 'When next enters' },
    { value: 'afterPrevious', label: 'After previous' },
    { value: 'withPrevious', label: 'With previous' },
    { value: 'exact', label: 'At time' },
  ],
  loop: [
    { value: 'afterPrevious', label: 'Once it has entered' },
    { value: 'exact', label: 'At time' },
  ],
};

const TRIGGERS: { value: Trigger['type']; label: string }[] = [
  { value: 'section', label: 'With section' },
  { value: 'click', label: 'On click' },
  { value: 'hover', label: 'On hover' },
  { value: 'viewport', label: 'In viewport' },
];

function triggerOf(type: Trigger['type']): Trigger {
  switch (type) {
    case 'click':
    case 'hover':
      return { type, targetId: null };
    case 'viewport':
      return { type, start: 'top 80%' };
    case 'scroll':
      return { type, start: 'top bottom', end: 'bottom top', scrub: true };
    default:
      return { type: 'section' };
  }
}

/** "When does it start": timing relative to other tracks, and what triggers it. */
export function TimingFields({ track, edit }: { track: Track; edit: Edit }) {
  const options = TIMING[track.kind] ?? TIMING.default!;
  return (
    <>
      <SelectField
        label="Timing"
        value={track.timing.mode}
        options={options}
        testId="timing-mode"
        onChange={(mode) =>
          edit((t) => {
            t.timing.mode = mode;
          })
        }
      />
      {track.kind !== 'loop' && (
        <SelectField
          label="Trigger"
          value={track.trigger.type}
          options={TRIGGERS}
          testId="trigger"
          onChange={(type) =>
            edit((t) => {
              if (t.trigger.type !== type) t.trigger = triggerOf(type);
            })
          }
        />
      )}
    </>
  );
}
