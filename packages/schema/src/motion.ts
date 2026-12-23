/*
 * Names and presets of the scroll behaviors. Free of zod, like page.ts, so the exported page's
 * runtime can use them without bundling the validation code. The schemas are in behavior.ts.
 */

export const APPEAR_TYPES = ['none', 'fade', 'rise', 'pop', 'scale'] as const;
export type AppearType = (typeof APPEAR_TYPES)[number];

/** The two moves an element can make while scrolling, in the order they play. */
export const PHASES = ['enter', 'leave'] as const;
export type Phase = (typeof PHASES)[number];

export const FEELS = ['smooth', 'snappy', 'bouncy', 'heavy'] as const;
export type FeelName = (typeof FEELS)[number];

/** GSAP ease names offered under "Advanced". */
export const EASES = [
  'linear',
  'power1.out',
  'power2.out',
  'power3.out',
  'power4.out',
  'expo.out',
  'power2.inOut',
  'power3.inOut',
  'back.out(1.7)',
  'elastic.out(1,0.5)',
] as const;
export type EaseName = (typeof EASES)[number];

/** Duration (seconds, for Appear) and ease. Scrubbed moves use the ease and lag by part of the duration. */
export const FEEL_PRESETS: Record<FeelName, { duration: number; ease: EaseName }> = {
  smooth: { duration: 0.8, ease: 'power2.out' },
  snappy: { duration: 0.4, ease: 'power4.out' },
  bouncy: { duration: 0.9, ease: 'back.out(1.7)' },
  heavy: { duration: 1.4, ease: 'power3.inOut' },
};

/**
 * Eases that overshoot and come back. A scrubbed move follows the scroll position, so an
 * overshoot would park the element past its end pose at the end of the range: moves don't
 * offer them (Bouncy is for Appear only) and the player swaps them for SCRUB_FALLBACK_EASE.
 */
export const OVERSHOOT_EASES: readonly EaseName[] = ['back.out(1.7)', 'elastic.out(1,0.5)'];
export const SCRUB_FALLBACK_EASE: EaseName = 'power2.out';
/** Feels offered for an element that moves while scrolling. */
export const MOVE_FEELS: readonly FeelName[] = FEELS.filter((f) => !OVERSHOOT_EASES.includes(FEEL_PRESETS[f].ease));

/** The ease a scrubbed move actually uses. */
export const scrubEase = (ease: EaseName): EaseName => (OVERSHOOT_EASES.includes(ease) ? SCRUB_FALLBACK_EASE : ease);

/**
 * The ease of an element's Leave: its Enter's in reverse, so an element that arrives slowing
 * down leaves speeding up.
 */
export const leaveEase = (ease: EaseName): string => scrubEase(ease).replace('.out', '.in');

export const MIN_SPEED = 0;
export const MAX_SPEED = 2;
