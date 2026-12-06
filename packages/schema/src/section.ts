import { z } from 'zod';
import { ColorValueSchema, IdSchema } from './common';
import { ElementSchema } from './element';
import { FeelRefSchema } from './feel';

export const PLAYBACK_TEMPLATES = [
  'auto',
  'click',
  'scrollPinned',
  'scrollTrigger',
  'horizontal',
  'stepper',
] as const;
export const PlaybackTemplateSchema = z.enum(PLAYBACK_TEMPLATES);
export type PlaybackTemplate = z.infer<typeof PlaybackTemplateSchema>;

export const TemplateOptionsSchema = z.object({
  /** scrollPinned / horizontal: scroll distance in viewport heights. */
  scrollLength: z.number().positive(),
  /** stepper: show the progress indicator. */
  showProgress: z.boolean(),
});
export type TemplateOptions = z.infer<typeof TemplateOptionsSchema>;

export const BackgroundSchema = z.object({
  color: ColorValueSchema,
  imageAssetId: IdSchema.nullable(),
  fit: z.enum(['cover', 'contain']),
});
export type Background = z.infer<typeof BackgroundSchema>;

export const StageSizeSchema = z.object({
  width: z.number().positive(),
  height: z.number().positive(),
});
export type StageSize = z.infer<typeof StageSizeSchema>;

/** How this section enters (from the previous one). */
export const TransitionSchema = z.object({
  effect: z.enum(['none', 'fade', 'push', 'maskWipe', 'zoom']),
  direction: z.enum(['left', 'right', 'up', 'down']),
  feel: FeelRefSchema,
});
export type Transition = z.infer<typeof TransitionSchema>;

export const SectionSchema = z.object({
  id: IdSchema,
  name: z.string(),
  template: PlaybackTemplateSchema,
  templateOptions: TemplateOptionsSchema,
  background: BackgroundSchema,
  stage: StageSizeSchema,
  transition: TransitionSchema,
  /** Flat list; hierarchy via `parentId`. Order = z-order among siblings. */
  elements: z.array(ElementSchema),
});
export type Section = z.infer<typeof SectionSchema>;
