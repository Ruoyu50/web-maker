import { z } from 'zod';
import { ColorSchema } from './common';

/*
 * Scroll behaviors of an element. Three ideas only:
 * - appear: plays once when the element scrolls into view (time-based, uses the feel);
 * - move: scrubbed by the scroll position between `from` and `to` (start pose → normal pose);
 * - speed: parallax, 1 = moves with the page.
 */

export const APPEAR_TYPES = ['none', 'fade', 'rise', 'pop', 'scale'] as const;
export type AppearType = (typeof APPEAR_TYPES)[number];

export const AppearSchema = z.object({
  type: z.enum(APPEAR_TYPES),
  /** Appear one after another with the other staggered elements that enter together. */
  stagger: z.boolean(),
});
export type Appear = z.infer<typeof AppearSchema>;

/**
 * Where a moving element starts, relative to its normal (end) pose. Offsets are design px,
 * `scale` multiplies, `rotate` adds degrees, `opacity` is absolute, `color` replaces the fill
 * (shapes) or text color; null keeps it.
 */
export const PoseSchema = z.object({
  dx: z.number(),
  dy: z.number(),
  scale: z.number().positive(),
  rotate: z.number(),
  opacity: z.number().min(0).max(1),
  color: ColorSchema.nullable(),
});
export type Pose = z.infer<typeof PoseSchema>;

/**
 * Move while scrolling. `from` / `to` are scroll positions in screens, measured from the moment
 * the section's top reaches the top of the window (negative = before that, while it scrolls in).
 * In a pinned section 0 … pin is the pinned stretch.
 */
export const MoveSchema = z
  .object({ start: PoseSchema, from: z.number(), to: z.number() })
  .refine((m) => m.to > m.from, { message: 'Move must end after it starts', path: ['to'] });
export type Move = z.infer<typeof MoveSchema>;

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

export const FeelSchema = z.object({
  /** "custom" once duration or ease is edited by hand. */
  preset: z.enum([...FEELS, 'custom']),
  duration: z.number().min(0.05).max(5),
  ease: z.enum(EASES),
});
export type Feel = z.infer<typeof FeelSchema>;

export const MIN_SPEED = 0;
export const MAX_SPEED = 2;

export const BehaviorFields = {
  appear: AppearSchema,
  move: MoveSchema.nullable(),
  /** Parallax: 1 = with the page, < 1 lags behind (feels far), > 1 runs ahead (feels near). */
  speed: z.number().min(MIN_SPEED).max(MAX_SPEED),
  feel: FeelSchema,
};

export function defaultFeel(name: FeelName = 'smooth'): Feel {
  return { preset: name, ...FEEL_PRESETS[name] };
}

export function defaultBehavior() {
  return {
    appear: { type: 'none', stagger: false } as Appear,
    move: null as Move | null,
    speed: 1,
    feel: defaultFeel(),
  };
}

/** The start pose equal to the end pose (nothing moves yet). */
export function neutralPose(opacity = 1): Pose {
  return { dx: 0, dy: 0, scale: 1, rotate: 0, opacity, color: null };
}
