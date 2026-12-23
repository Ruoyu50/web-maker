import { z } from 'zod';
import { ColorSchema } from './common';
import { APPEAR_TYPES, EASES, FEEL_PRESETS, FEELS, MAX_SPEED, MIN_SPEED, type FeelName } from './motion';

/*
 * Scroll behaviors of an element. Three ideas only:
 * - appear: plays when the element scrolls into view (time-based, uses the feel), and can fade
 *   it out again after a scroll position;
 * - enter / leave: scrubbed by the scroll position. Enter moves the element from a pose to its
 *   normal one, Leave from its normal pose to another; in between it stays. Either can be off;
 * - speed: parallax, 1 = moves with the page.
 */

// The names and presets (APPEAR_TYPES, FEELS, EASES, FEEL_PRESETS, …) are in motion.ts.

export const AppearSchema = z.object({
  type: z.enum(APPEAR_TYPES),
  /** Appear one after another with the other staggered elements that enter together. */
  stagger: z.boolean(),
  /**
   * "Fade out after": a scroll position (screens into the section, like a move's `from`) after
   * which the element fades out; it fades back in when scrolling back above it. null = stays.
   */
  fadeOut: z.number().nullable(),
});
export type Appear = z.infer<typeof AppearSchema>;

/**
 * Where an element comes from or goes to, relative to its normal pose. Offsets are design px,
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
 * One move while scrolling, between `pose` and the normal pose. `from` / `to` are scroll
 * positions in screens, measured from the moment the section's top reaches the top of the window
 * (negative = before that, while it scrolls in). In a pinned section 0 … pin is the pinned
 * stretch. The editor keeps an element's Leave from starting before its Enter has ended.
 */
export const MoveSchema = z
  .object({
    pose: PoseSchema,
    from: z.number(),
    to: z.number(),
    /**
     * A pose entirely outside the page is also kept outside the window, however wide or tall it
     * is. false only for moves made before version 4, so those pages play as they did.
     */
    clearWindow: z.boolean(),
  })
  .refine((m) => m.to > m.from, { message: 'Move must end after it starts', path: ['to'] });
export type Move = z.infer<typeof MoveSchema>;

export const FeelSchema = z.object({
  /** "custom" once duration or ease is edited by hand. */
  preset: z.enum([...FEELS, 'custom']),
  duration: z.number().min(0.05).max(5),
  ease: z.enum(EASES),
});
export type Feel = z.infer<typeof FeelSchema>;

export const BehaviorFields = {
  appear: AppearSchema,
  enter: MoveSchema.nullable(),
  leave: MoveSchema.nullable(),
  /** Parallax: 1 = with the page, < 1 lags behind (feels far), > 1 runs ahead (feels near). */
  speed: z.number().min(MIN_SPEED).max(MAX_SPEED),
  feel: FeelSchema,
};

export function defaultFeel(name: FeelName = 'smooth'): Feel {
  return { preset: name, ...FEEL_PRESETS[name] };
}

export function defaultBehavior() {
  return {
    appear: { type: 'none', stagger: false, fadeOut: null } as Appear,
    enter: null as Move | null,
    leave: null as Move | null,
    speed: 1,
    feel: defaultFeel(),
  };
}

/** The pose equal to the normal one (nothing moves). */
export function neutralPose(opacity = 1): Pose {
  return { dx: 0, dy: 0, scale: 1, rotate: 0, opacity, color: null };
}
