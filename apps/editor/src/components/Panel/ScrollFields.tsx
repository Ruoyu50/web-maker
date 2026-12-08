import {
  APPEAR_TYPES,
  EASES,
  FEELS,
  MAX_SPEED,
  MIN_SPEED,
  MOVE_FEELS,
  neutralPose,
  OVERSHOOT_EASES,
  type AppearType,
  type Element,
  type FeelName,
  type Project,
} from '@mg/schema';
import { baseColor } from '@mg/engine';
import { MIN_RANGE } from '../../model/behavior';
import { editFeel, editSelected, editStartPose, setFadingOut, setFeel, setMoving } from '../../store/actions';
import { useUi } from '../../store/uiStore';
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

/** The three scroll behaviors of the selected elements, and their feel. */
export function ScrollFields({ els }: { els: Element[] }) {
  const poseEdit = useUi((s) => s.poseEdit);
  const appear = shared(els, (e) => e.appear.type);
  const moving = shared(els, (e) => !!e.move);
  const single = els.length === 1 ? els[0] : undefined;
  const feelPreset = shared(els, (e) => e.feel.preset);
  const fading = shared(els, (e) => e.appear.fadeOut !== null);
  const showFeel = els.some((e) => e.appear.type !== 'none' || e.move || e.appear.fadeOut !== null);
  // A move follows the scroll position, so it can't overshoot: no Bouncy, no overshooting eases.
  const anyMoving = els.some((e) => e.move);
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

      <CheckField label="Move while scrolling" value={moving} onChange={setMoving} testId="field-move" />
      {moving === true && (
        <>
          <button
            className={`pose-toggle ${poseEdit ? 'pose-toggle--on' : ''}`}
            aria-pressed={poseEdit}
            onClick={() => useUi.getState().set({ poseEdit: !poseEdit })}
            data-testid="set-start-pose"
            title="Drag, scale, rotate and recolor the element into where it starts. Its normal position is where it ends."
          >
            {poseEdit ? 'Done setting start pose' : 'Set start pose'}
          </button>
          {single?.move && (
            <div className="field-row">
              <NumberField
                label="From"
                value={single.move.from}
                step={0.1}
                suffix="scr"
                onChange={(f, live) => editSelected((e) => void (e.move && (e.move.from = Math.min(round1(f(e.move.from)), e.move.to - MIN_RANGE))), live)}
                testId="field-move-from"
              />
              <NumberField
                label="To"
                value={single.move.to}
                step={0.1}
                suffix="scr"
                onChange={(f, live) => editSelected((e) => void (e.move && (e.move.to = Math.max(round1(f(e.move.to)), e.move.from + MIN_RANGE))), live)}
                testId="field-move-to"
              />
            </div>
          )}
        </>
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

/** Replaces the style fields while "Set start pose" is on. */
export function StartPoseFields({ project, els }: { project: Project; els: Element[] }) {
  const movers = els.filter((e) => e.move);
  const colored = movers.filter((e) => baseColor(e) !== null);
  const color = shared(colored, (e) => e.move!.start.color ?? baseColor(e)!);
  return (
    <div className="panel-group panel-group--pose" data-testid="start-pose-fields">
      <p className="field-hint">
        Start pose: drag, use the corners to scale and the outside of a corner to rotate. The dashed outline is where it ends.
      </p>
      {colored.length > 0 && (
        <ColorField
          label="Color"
          palette={project.palette}
          value={color}
          onChange={(v, live) => editStartPose((pose, el) => void (pose.color = v === baseColor(el) ? null : v), live)}
          testId="field-start-color"
        />
      )}
      <NumberField
        label="Opacity"
        value={shared(movers, (e) => e.move!.start.opacity)}
        scale={100}
        min={0}
        max={1}
        suffix="%"
        onChange={(f, live) => editStartPose((pose) => void (pose.opacity = f(pose.opacity)), live)}
        testId="field-start-opacity"
      />
      <NumberField
        label="Scale"
        value={shared(movers, (e) => e.move!.start.scale)}
        scale={100}
        min={0.05}
        max={20}
        suffix="%"
        onChange={(f, live) => editStartPose((pose) => void (pose.scale = round2(f(pose.scale))), live)}
        testId="field-start-scale"
      />
      <NumberField
        label="Rotate"
        value={shared(movers, (e) => e.move!.start.rotate)}
        suffix="°"
        onChange={(f, live) => editStartPose((pose) => void (pose.rotate = round1(f(pose.rotate))), live)}
        testId="field-start-rotate"
      />
      <div className="floating-panel__actions">
        <button onClick={() => editStartPose((pose, el) => Object.assign(pose, neutralPose(el.opacity)))}>Reset start</button>
        <button className="pose-done" onClick={() => useUi.getState().set({ poseEdit: false })}>Done</button>
      </div>
    </div>
  );
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;
