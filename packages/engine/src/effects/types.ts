import type { gsap } from 'gsap';
import type { EffectParamValue, Element, FeelParams, TrackKind } from '@mg/schema';
import type { MotionKey, MotionState, MotionTarget } from '../motion/motionState';

/** Describes one effect parameter so the editor can draw a control for it. */
export interface ParamDef {
  key: string;
  label: string;
  type: 'number' | 'select' | 'boolean';
  default: EffectParamValue;
  options?: readonly { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** Shown in the default panel; the rest live under "Advanced". */
  basic?: boolean;
  /** Only relevant (and shown) when this returns true for the current params. */
  showIf?(params: Params): boolean;
}

export type Params = Record<string, EffectParamValue>;

/** How a track plays its effect: in = arrive, out = leave (reverse), once = emphasis, loop. */
export type PlayMode = 'in' | 'out' | 'once' | 'loop';

export interface DurationContext {
  params: Params;
  feel: FeelParams;
  element: Element;
}

export interface BuildContext extends DurationContext {
  /** Timeline to add tweens to, at time `at`. Loops get their own repeating timeline. */
  tl: gsap.core.Timeline;
  at: number;
  mode: PlayMode;
  /** Seconds, as computed by the scheduler (= `duration()` of the effect). */
  duration: number;
  target: MotionTarget;
  /** Split the target's text into units (SplitText); reverted when the player is destroyed. */
  split(unit: 'chars' | 'words'): HTMLElement[];
}

export interface EffectDef {
  id: string;
  label: string;
  /** Track kinds this effect can be used on. */
  kinds: readonly TrackKind[];
  /** Only offered for text elements. */
  textOnly?: boolean;
  params: readonly ParamDef[];
  /**
   * For in/out effects: the "away" state (hidden, offset…). In tweens from it to rest, out
   * tweens from rest to it. Effects without it implement `build`.
   */
  offState?(ctx: DurationContext): Partial<MotionState>;
  build?(ctx: BuildContext): void;
  /** Seconds for one target; defaults to the feel's duration. */
  duration?(ctx: DurationContext): number;
}

export type { MotionKey };
