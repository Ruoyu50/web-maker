import { useState } from 'react';
import type { Draft } from 'immer';
import { effectOf, effectsFor } from '@mg/engine';
import { resolveFeel, type Project, type Track } from '@mg/schema';
import type { TrackCard as Card } from '../../../model/tracks';
import { deleteCard, editCard, saveCardFeelAsPreset } from '../../../store/trackActions';
import { useUi } from '../../../store/uiStore';
import { AdvancedFields } from './AdvancedFields';
import { BatchToggle } from './BatchToggle';
import { EffectPicker } from './EffectPicker';
import { FeelPicker } from './FeelPicker';
import { ParamField } from './ParamField';
import { StaggerFields } from './StaggerFields';
import { TimingFields } from './TimingFields';

export const KIND_LABEL: Record<Track['kind'], string> = {
  in: 'In',
  out: 'Out',
  emphasis: 'Emphasis',
  loop: 'Loop',
  scroll: 'Scroll',
  interaction: 'Interaction',
};

interface Props {
  card: Card;
  project: Project;
  selectedIds: readonly string[];
}

/** One track (or one batch of tracks): effect → feel → timing → stagger → advanced numbers. */
export function TrackCard({ card, project, selectedIds }: Props) {
  const batchSingle = useUi((s) => s.batchSingle);
  const [open, setOpen] = useState(true);
  const [advanced, setAdvanced] = useState(false);

  const singleId = card.batchId ? batchSingle[card.batchId] : undefined;
  const rep = card.members.find((m) => m.track.id === singleId) ?? card.members[0]!;
  const { track, element } = rep;
  const { def, params } = effectOf(track, element);
  const feel = resolveFeel(track.feel, project);
  const editing = singleId ? [rep] : card.members;
  const edit = (fn: (t: Draft<Track>) => void, live = false) => editCard(card, fn, live);
  const batchMode = !!card.batchId && !singleId;

  return (
    <div className={`track-card ${track.enabled ? '' : 'is-disabled'}`} data-testid="track-card" data-kind={card.kind}>
      <div className="track-card__header">
        <button className="layer-row__chevron" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '▾' : '▸'}
        </button>
        <span className={`kind-badge kind-badge--${card.kind}`}>{KIND_LABEL[card.kind]}</span>
        <span className="track-card__title">{def.label}</span>
        {card.batchId && <span className="track-card__count" data-testid="batch-count">×{card.members.length}</span>}
        <input
          type="checkbox"
          title="Enabled"
          aria-label="Enabled"
          checked={track.enabled}
          onChange={(e) => edit((t) => void (t.enabled = e.target.checked))}
        />
        <button className="icon-btn" title="Delete track" aria-label="Delete track" data-testid="delete-track" onClick={() => deleteCard(card)}>
          ✕
        </button>
      </div>

      {open && (
        <div className="track-card__body">
          {card.batchId && <BatchToggle card={{ ...card, batchId: card.batchId }} singleId={singleId} selectedIds={selectedIds} />}
          <EffectPicker
            effects={effectsFor(card.kind, editing.map((m) => m.element))}
            value={def.id}
            kind={card.kind}
            params={params}
            feel={feel}
            project={project}
            onPick={(id) =>
              edit((t) => {
                if (t.effect.id !== id) t.effect = { id, params: {} };
              })
            }
          />
          {def.params
            .filter((p) => p.basic && (p.showIf?.(params) ?? true))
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
          {card.kind !== 'loop' && (
            <FeelPicker
              feels={project.feels}
              value={track.feel}
              onPreset={(presetId) => edit((t) => void (t.feel = { kind: 'preset', presetId }))}
              onCustom={() => edit((t) => void (t.feel = { kind: 'custom', ...structuredClone(feel) }))}
            />
          )}
          <TimingFields track={track} edit={edit} />
          {(batchMode || (!card.batchId && element.type === 'group')) && (
            <StaggerFields track={track} edit={edit} isGroup={!card.batchId && element.type === 'group'} />
          )}
          <button className="disclosure" aria-expanded={advanced} data-testid="advanced-toggle" onClick={() => setAdvanced(!advanced)}>
            {advanced ? '▾' : '▸'} Advanced
          </button>
          {advanced && (
            <AdvancedFields
              track={track}
              project={project}
              def={def}
              params={params}
              edit={edit}
              onSavePreset={(f) => saveCardFeelAsPreset(card, f)}
            />
          )}
        </div>
      )}
    </div>
  );
}
