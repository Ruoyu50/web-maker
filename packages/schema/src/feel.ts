import { z } from 'zod';
import { IdSchema } from './common';

/**
 * The numbers behind a "feel": how long a motion takes and how it accelerates.
 * `extra` holds effect-agnostic modifiers (e.g. `distance` multiplier, `overshoot`).
 */
export const FeelParamsSchema = z.object({
  /** Seconds. */
  duration: z.number().nonnegative(),
  /** GSAP ease string, e.g. "power2.out", "back.out(1.7)". */
  ease: z.string().min(1),
  extra: z.record(z.string(), z.number()),
});
export type FeelParams = z.infer<typeof FeelParamsSchema>;

/** A named, reusable feel. Built-ins can be edited but not deleted. */
export const FeelPresetSchema = FeelParamsSchema.extend({
  id: IdSchema,
  name: z.string().min(1),
  builtIn: z.boolean(),
});
export type FeelPreset = z.infer<typeof FeelPresetSchema>;

/**
 * How a track (or transition) chooses its feel: by preset id (editing the preset
 * updates every use) or with custom numbers.
 */
export const FeelRefSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('preset'), presetId: IdSchema }),
  FeelParamsSchema.extend({ kind: z.literal('custom') }),
]);
export type FeelRef = z.infer<typeof FeelRefSchema>;
