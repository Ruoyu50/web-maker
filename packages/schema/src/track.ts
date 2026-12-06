import { z } from 'zod';
import { IdSchema } from './common';
import { FeelRefSchema } from './feel';

export const TRACK_KINDS = ['in', 'out', 'emphasis', 'loop', 'scroll', 'interaction'] as const;
export const TrackKindSchema = z.enum(TRACK_KINDS);
export type TrackKind = z.infer<typeof TrackKindSchema>;

export const EffectParamValueSchema = z.union([z.number(), z.string(), z.boolean()]);
export type EffectParamValue = z.infer<typeof EffectParamValueSchema>;

/** Which effect a track runs (e.g. "fade", "slide", "maskReveal") and its parameters. */
export const EffectSchema = z.object({
  id: z.string().min(1),
  params: z.record(z.string(), EffectParamValueSchema),
});
export type Effect = z.infer<typeof EffectSchema>;

/**
 * What starts a track.
 * - section: follow the section's playback template (the default)
 * - click / hover: user interaction on the element (or on `targetId`)
 * - viewport: plays once when the element enters the viewport
 * - scroll: progress is bound to scroll position between `start` and `end`
 */
export const TriggerSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('section') }),
  z.object({ type: z.literal('click'), targetId: IdSchema.nullable() }),
  z.object({ type: z.literal('hover'), targetId: IdSchema.nullable() }),
  z.object({ type: z.literal('viewport'), start: z.string().min(1) }),
  z.object({
    type: z.literal('scroll'),
    start: z.string().min(1),
    end: z.string().min(1),
    /** true = locked to scroll; number = seconds of smoothing. */
    scrub: z.union([z.boolean(), z.number().nonnegative()]),
  }),
]);
export type Trigger = z.infer<typeof TriggerSchema>;

/**
 * When a track starts relative to others in the section timeline.
 * - afterPrevious / withPrevious: `offset` is an extra delay in seconds (may be negative)
 * - exact: `offset` is the absolute start time in seconds
 * - withNextIn: (out tracks) leave when the next element enters, or at section end if last
 */
export const TIMING_MODES = ['afterPrevious', 'withPrevious', 'exact', 'withNextIn'] as const;
export const TimingSchema = z.object({
  mode: z.enum(TIMING_MODES),
  offset: z.number(),
});
export type Timing = z.infer<typeof TimingSchema>;

export const STAGGER_ORDERS = [
  'selection',
  'leftToRight',
  'rightToLeft',
  'topToBottom',
  'bottomToTop',
  'centerOut',
  'edgesIn',
  'random',
] as const;

/**
 * Stagger spreads one motion over several elements.
 * - target "batch": tracks sharing `batchId` (created together on a multi-selection)
 * - target "children": a group's track runs on each child instead of the group box
 */
export const StaggerSchema = z.object({
  target: z.enum(['batch', 'children']),
  batchId: IdSchema.nullable(),
  order: z.enum(STAGGER_ORDERS),
  /** Seconds between consecutive starts. */
  interval: z.number().nonnegative(),
  /** Seed for "random" so the order is stable between preview and export. */
  seed: z.number().int(),
});
export type Stagger = z.infer<typeof StaggerSchema>;

/** Advanced: explicit states inside a track. `time` is 0..1 of the track's duration. */
export const KeyframeSchema = z.object({
  id: IdSchema,
  time: z.number().min(0).max(1),
  props: z.record(z.string(), z.union([z.number(), z.string()])),
  ease: z.string().nullable(),
});
export type Keyframe = z.infer<typeof KeyframeSchema>;

export const TrackSchema = z.object({
  id: IdSchema,
  kind: TrackKindSchema,
  enabled: z.boolean(),
  effect: EffectSchema,
  feel: FeelRefSchema,
  trigger: TriggerSchema,
  timing: TimingSchema,
  stagger: StaggerSchema.nullable(),
  /** Empty = the effect drives the motion. Non-empty = keyframes override the effect. */
  keyframes: z.array(KeyframeSchema),
});
export type Track = z.infer<typeof TrackSchema>;
