import {
  APPEAR_TYPES,
  EASES,
  FEELS,
  MAX_SPEED,
  MIN_SPEED,
  MOVE_FEELS,
  OVERSHOOT_EASES,
  PHASES,
  type AppearType,
  type Element,
  type FeelName,
  type Phase,
  type Pose,
  type Project,
  type Section,
} from '@mg/schema';
import { baseColor } from '@mg/engine';
import { defaultPose } from '../../model/behavior';
import { editFeel, editMoveTime, editPose, editSelected, leaveGhosts, setFadingOut, setFeel, setMoving, switchPin } from '../../store/actions';
import { CheckField } from '../fields/CheckField';
import { ColorField } from '../fields/ColorField';
import { NumberField } from '../fields/NumberField';
import { SelectField } from '../fields/SelectField';
import { SliderField } from '../fields/SliderField';
import { shared } from '../fields/mixed';

const APPEAR_LABELS: Record<AppearType, string> = { none: 'None', fade: 'Fade', rise: 'Rise', pop: 'Pop', scale: 'Scale' };
const FEEL_LABELS: Record<FeelName | 'custom', string> = {
  smooth: 'Smooth',
  snappy: 'Snappy',
  bouncy: 'Bouncy',
  heavy: 'Heavy',
  custom: 'Custom',
};

/** The scroll behaviors of the selected elements, and their feel. */
export function ScrollFields({ els, section }: { els: Element[]; section: Section }) {
  const appear = shared(els, (e) => e.appear.type);
  const feelPreset = shared(els, (e) => e.feel.preset);
  const fading = shared(els, (e) => e.appear.fadeOut !== null);
  const showFeel = els.some((e) => e.appear.type !== 'none' || e.enter || e.leave || e.appear.fadeOut !== null);
  // A move follows the scroll position, so it can't overshoot: no Bouncy, no overshooting eases.
  const anyMoving = els.some((e) => e.enter || e.leave);
  const feels: readonly FeelName[] = anyMoving ? MOVE_FEELS : FEELS;
  const eases = anyMoving ? EASES.filter((e) => !OVERSHOOT_EASES.includes(e)) : EASES;
  const ease = shared(els, (e) => e.feel.ease);

  return (
    <div className="panel-group" data-testid="scroll-fields">
      <div className="panel-group__title">Scroll</div>
      <SelectField
        label="Appear"
        value={appear}
        options={APPEAR_TYPES.map((t) => ({ value: t, label: APPEAR_LABELS[t] }))}
        onChange={(v) => editSelected((e) => void (e.appear.type = v))}
        testId="field-appear"
      />
      {appear !== 'none' && (
        <CheckField
          label="Stagger with others"
          title="Appear one after another with the other staggered elements entering at the same time"
          value={shared(els, (e) => e.appear.stagger)}
          onChange={(v) => editSelected((e) => void (e.appear.stagger = v))}
          testId="field-stagger"
        />
      )}
      <CheckField
        label="Fade out after"
        title="Fade out once the page has scrolled this far into the section (in screens, like a move's From); scrolling back above it fades it in again"
        value={fading}
        onChange={setFadingOut}
        testId="field-fade-out"
      />
      {fading === true && (
        <NumberField
          label="After"
          value={shared(els, (e) => e.appear.fadeOut!)}
          step={0.1}
          suffix="scr"
          onChange={(f, live) => editSelected((e) => void (e.appear.fadeOut !== null && (e.appear.fadeOut = round1(f(e.appear.fadeOut)))), live)}
          testId="field-fade-out-at"
        />
      )}

      {PHASES.map((phase) => (
        <MoveRow key={phase} phase={phase} els={els} />
      ))}
      {anyMoving && section.pin === 0 && (
        <div className="panel-note" data-testid="pin-note">
          <p>
            Not pinned, so it can’t stay in place.
            {section.height !== 1 && ' A pinned section is one screen tall.'}
          </p>
          <button onClick={() => switchPin(section.id)} data-testid="pin-section">Pin this section</button>
        </div>
      )}

      <SliderField
        label="Speed"
        title="Parallax: below 1× the element lags behind the page (feels far), above 1× it runs ahead (feels near)"
        value={shared(els, (e) => e.speed)}
        min={MIN_SPEED}
        max={MAX_SPEED}
        step={0.05}
        format={(v) => `${Math.round(v * 100) / 100}×`}
        onChange={(v, live) => editSelected((e) => void (e.speed = v), live)}
        testId="field-speed"
      />

      {showFeel && (
        <>
          <SelectField
            label="Feel"
            value={feelPreset}
            options={[...feels, ...(feelPreset === 'custom' ? (['custom'] as const) : [])].map((f) => ({ value: f, label: FEEL_LABELS[f] }))}
            onChange={(v) => v !== 'custom' && setFeel(v)}
            testId="field-feel"
          />
          <details className="advanced">
            <summary>Advanced</summary>
            <NumberField
              label="Duration"
              value={shared(els, (e) => e.feel.duration)}
              step={0.05}
              min={0.05}
              max={5}
              suffix="s"
              onChange={(f, live) => editFeel((feel) => void (feel.duration = round2(f(feel.duration))), live)}
              testId="field-duration"
            />
            <SelectField
              label="Ease"
              value={ease}
              options={eases.map((e) => ({ value: e, label: e }))}
              onChange={(v) => editFeel((feel) => void (feel.ease = v))}
              testId="field-ease"
            />
            <p className="field-hint">
              Duration is how long an Appear or a fade-out plays; a move trails the scroll by half of it.
              {anyMoving && ' Bouncy is for Appear only: a move follows the scroll and never overshoots.'}
            </p>
          </details>
        </>
      )}
    </div>
  );
}

const MOVES: Record<Phase, { label: string; title: string }> = {
  enter: { label: 'Enter', title: 'Comes in from somewhere else while the page scrolls' },
  leave: { label: 'Leave', title: 'Goes somewhere else while the page scrolls' },
};

/** Enter or Leave: on or off, and when it plays (screens into the section). */
function MoveRow({ phase, els }: { phase: Phase; els: Element[] }) {
  const on = shared(els, (e) => !!e[phase]);
  const { label, title } = MOVES[phase];
  return (
    <div className="move-row">
      <CheckField label={label} title={title} value={on} onChange={(v) => setMoving(phase, v)} testId={`field-${phase}`} />
      {on === true &&
        (['from', 'to'] as const).map((edge) => (
          <NumberField
            key={edge}
            label={edge === 'from' ? 'From' : 'To'}
            value={shared(els, (e) => e[phase]![edge])}
            step={0.1}
            onChange={(f, live) => editMoveTime(phase, edge, f, live)}
            testId={`field-${phase}-${edge}`}
          />
        ))}
    </div>
  );
}

/** Replaces the style fields while only ghosts are selected: how the elements look there. */
export function PoseFields({ project, ghosts }: { project: Project; ghosts: { el: Element; phase: Phase }[] }) {
  const value = <T,>(read: (pose: Pose) => T) => shared(ghosts, ({ el, phase }) => read(el[phase]!.pose));
  return (
    <div className="panel-group panel-group--pose" data-testid="pose-fields">
      {ghosts.every(({ el }) => baseColor(el) !== null) && (
        <ColorField
          label="Color"
          palette={project.palette}
          value={shared(ghosts, ({ el, phase }) => el[phase]!.pose.color ?? baseColor(el)!)}
          onChange={(v, live) => editPose((p, el) => void (p.color = v === baseColor(el) ? null : v), live)}
          testId="field-pose-color"
        />
      )}
      <NumberField label="Opacity" value={value((p) => p.opacity)} scale={100} min={0} max={1} suffix="%" onChange={(f, live) => editPose((p) => void (p.opacity = f(p.opacity)), live)} testId="field-pose-opacity" />
      <NumberField label="Scale" value={value((p) => p.scale)} scale={100} min={0.05} max={20} suffix="%" onChange={(f, live) => editPose((p) => void (p.scale = round2(f(p.scale))), live)} testId="field-pose-scale" />
      <NumberField label="Rotate" value={value((p) => p.rotate)} suffix="°" onChange={(f, live) => editPose((p) => void (p.rotate = round1(f(p.rotate))), live)} testId="field-pose-rotate" />
      <div className="floating-panel__actions">
        <button onClick={() => editPose((p, el, phase) => Object.assign(p, defaultPose(el, phase)))}>Reset</button>
        <button className="pose-done" onClick={leaveGhosts}>Done</button>
      </div>
    </div>
  );
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;
