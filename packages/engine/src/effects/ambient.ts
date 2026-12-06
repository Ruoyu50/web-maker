import { distanceScale, num } from './params';
import type { EffectDef } from './types';

/*
 * Emphasis (one-off while the element is on stage) and loops (repeat forever). They use their
 * own motion channels (emScale, lpScale, lpY), so they stack on top of in / out motion.
 */

export const pulse: EffectDef = {
  id: 'pulse',
  label: 'Pulse',
  kinds: ['emphasis'],
  params: [{ key: 'amount', label: 'Amount', type: 'number', default: 0.08, min: 0, max: 2, step: 0.01 }],
  build({ tl, at, target, params, feel, duration }) {
    tl.fromTo(
      target.state,
      { emScale: 1 },
      { emScale: 1 + num(params, 'amount', 0.08), duration: duration / 2, ease: feel.ease, yoyo: true, repeat: 1, immediateRender: false },
      at,
    );
  },
};

// Loops don't use the feel's duration, so their timing knobs are in the basic panel.
const period = { key: 'period', label: 'Period', type: 'number', default: 3, min: 0.2, max: 60, step: 0.1, unit: 's', basic: true } as const;
const loopDuration: EffectDef['duration'] = ({ params }) => num(params, 'period', 3);

/** Loops build ONE cycle into their own timeline, which the player repeats. */
export const breathe: EffectDef = {
  id: 'breathe',
  label: 'Breathe',
  kinds: ['loop'],
  params: [{ key: 'amount', label: 'Amount', type: 'number', default: 0.04, min: 0, max: 1, step: 0.01, basic: true }, period],
  duration: loopDuration,
  build({ tl, at, target, params, duration }) {
    tl.fromTo(
      target.state,
      { lpScale: 1 },
      { lpScale: 1 + num(params, 'amount', 0.04), duration: duration / 2, ease: 'sine.inOut', yoyo: true, repeat: 1, immediateRender: false },
      at,
    );
  },
};

export const float: EffectDef = {
  id: 'float',
  label: 'Float',
  kinds: ['loop'],
  params: [{ key: 'distance', label: 'Distance', type: 'number', default: 12, min: 0, step: 1, unit: 'px', basic: true }, period],
  duration: loopDuration,
  build({ tl, at, target, params, feel, duration }) {
    tl.fromTo(
      target.state,
      { lpY: 0 },
      { lpY: -num(params, 'distance', 12) * distanceScale(feel.extra), duration: duration / 2, ease: 'sine.inOut', yoyo: true, repeat: 1, immediateRender: false },
      at,
    );
  },
};
