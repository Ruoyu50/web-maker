import type { FeelParams } from '@mg/schema';
import { SIDE_OPTIONS, bool, distanceScale, num, str } from './params';
import type { EffectDef, ParamDef, Params } from './types';

/*
 * In / out effects. Each one only describes its "away" state; in tweens from it to rest and
 * out tweens from rest to it (see player/buildTrack.ts), so out is always the exact reverse of in.
 */

const IN_OUT = ['in', 'out'] as const;

const fadeParam: ParamDef = { key: 'fade', label: 'Fade', type: 'boolean', default: true };

export const fade: EffectDef = {
  id: 'fade',
  label: 'Fade',
  kinds: IN_OUT,
  params: [],
  offState: () => ({ opacity: 0 }),
};

export const SLIDE_DIRECTIONS = [...SIDE_OPTIONS, { value: 'custom', label: 'Custom (marker)' }] as const;

/** Offset of the slide's away position from the element's resting position, stage px. */
export function slideOffset(params: Params, feel: Pick<FeelParams, 'extra'>): { x: number; y: number } {
  const direction = str(params, 'direction', 'bottom');
  if (direction === 'custom') return { x: num(params, 'dx'), y: num(params, 'dy') };
  const d = num(params, 'distance', 120) * distanceScale(feel.extra);
  switch (direction) {
    case 'left':
      return { x: -d, y: 0 };
    case 'right':
      return { x: d, y: 0 };
    case 'top':
      return { x: 0, y: -d };
    default:
      return { x: 0, y: d };
  }
}

const isCustom = (p: Params) => p.direction === 'custom';

export const slide: EffectDef = {
  id: 'slide',
  label: 'Slide',
  kinds: IN_OUT,
  params: [
    { key: 'direction', label: 'From', type: 'select', default: 'bottom', options: SLIDE_DIRECTIONS, basic: true },
    { key: 'distance', label: 'Distance', type: 'number', default: 120, min: 0, step: 1, unit: 'px', showIf: (p) => !isCustom(p) },
    fadeParam,
    // Set by dragging the canvas marker (direction = custom).
    { key: 'dx', label: 'Offset X', type: 'number', default: 0, step: 1, unit: 'px', showIf: isCustom },
    { key: 'dy', label: 'Offset Y', type: 'number', default: 120, step: 1, unit: 'px', showIf: isCustom },
  ],
  offState: ({ params, feel }) => {
    const o = slideOffset(params, feel);
    return { x: o.x, y: o.y, ...(bool(params, 'fade', true) ? { opacity: 0 } : {}) };
  },
};

export const scale: EffectDef = {
  id: 'scale',
  label: 'Scale',
  kinds: IN_OUT,
  params: [
    { key: 'from', label: 'Scale from', type: 'number', default: 0.6, min: 0, max: 4, step: 0.05 },
    fadeParam,
  ],
  offState: ({ params }) => ({ scale: num(params, 'from', 0.6), ...(bool(params, 'fade', true) ? { opacity: 0 } : {}) }),
};

export const blurFade: EffectDef = {
  id: 'blurFade',
  label: 'Blur fade',
  kinds: IN_OUT,
  params: [{ key: 'blur', label: 'Blur', type: 'number', default: 16, min: 0, max: 200, step: 1, unit: 'px' }],
  offState: ({ params }) => ({ blur: num(params, 'blur', 16), opacity: 0 }),
};

/** "From left" = the reveal starts at the left edge and wipes rightwards. */
export const maskReveal: EffectDef = {
  id: 'maskReveal',
  label: 'Mask reveal',
  kinds: IN_OUT,
  params: [{ key: 'direction', label: 'From', type: 'select', default: 'left', options: SIDE_OPTIONS, basic: true }],
  offState: ({ params }) => {
    switch (str(params, 'direction', 'left')) {
      case 'right':
        return { clipL: 100 };
      case 'top':
        return { clipB: 100 };
      case 'bottom':
        return { clipT: 100 };
      default:
        return { clipR: 100 };
    }
  },
};
