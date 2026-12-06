import type { Draft } from 'immer';
import { createStagger, type Stagger, type Track } from '@mg/schema';
import { NumberField } from '../fields/NumberField';
import { SelectField } from '../fields/SelectField';

type Edit = (fn: (t: Draft<Track>) => void, live?: boolean) => void;

const ORDERS: { value: Stagger['order']; label: string }[] = [
  { value: 'leftToRight', label: 'Left to right' },
  { value: 'rightToLeft', label: 'Right to left' },
  { value: 'topToBottom', label: 'Top to bottom' },
  { value: 'bottomToTop', label: 'Bottom to top' },
  { value: 'centerOut', label: 'Center out' },
  { value: 'edgesIn', label: 'Edges in' },
  { value: 'random', label: 'Random' },
  { value: 'selection', label: 'Timeline order' },
];

interface Props {
  track: Track;
  edit: Edit;
  /** A single group: offer "whole group / each child". */
  isGroup: boolean;
}

/** Order and spacing for a batch, or for a group animating each child. */
export function StaggerFields({ track, edit, isGroup }: Props) {
  const stagger = track.stagger;
  return (
    <div className="stagger" data-testid="stagger">
      {isGroup && (
        <SelectField
          label="Animate"
          value={stagger?.target === 'children' ? 'children' : 'group'}
          options={[
            { value: 'group', label: 'Whole group' },
            { value: 'children', label: 'Each child' },
          ]}
          testId="stagger-target"
          onChange={(v) =>
            edit((t) => {
              t.stagger = v === 'children' ? createStagger('children') : null;
            })
          }
        />
      )}
      {stagger && (
        <>
          <SelectField
            label="Order"
            value={stagger.order}
            options={ORDERS}
            testId="stagger-order"
            onChange={(order) =>
              edit((t) => {
                if (t.stagger) t.stagger.order = order;
              })
            }
          />
          <NumberField
            label="Interval"
            value={stagger.interval}
            step={0.01}
            min={0}
            suffix="s"
            testId="stagger-interval"
            onChange={(update, live) =>
              edit((t) => {
                if (t.stagger) t.stagger.interval = update(t.stagger.interval);
              }, live)
            }
          />
        </>
      )}
    </div>
  );
}
