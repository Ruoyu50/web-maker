import { z } from 'zod';
import { ColorSchema, IdSchema } from './common';
import { ElementSchema } from './element';

// Page geometry (PAGE_WIDTH, SCREEN_HEIGHT, stageScreens, sectionScreens, stageHeight, pageMap)
// lives in page.ts.

export const MIN_SECTION_HEIGHT = 0.5;
export const MAX_SECTION_HEIGHT = 10;

export const MAX_PIN = 10;

const RangeSchema = z.object({ from: z.number(), to: z.number() });

/**
 * How the section was before its pin was last switched: its pinned self while it isn't pinned, and
 * the other way round. Switching again brings it back. Optional: absent until the first switch.
 */
export const PinMemorySchema = z.object({
  pin: z.number().min(0).max(MAX_PIN),
  height: z.number().min(MIN_SECTION_HEIGHT).max(MAX_SECTION_HEIGHT),
  /** When each moving element entered and left, by element id. */
  times: z.record(z.string(), z.object({ enter: RangeSchema.nullable(), leave: RangeSchema.nullable() })),
});
export type PinMemory = z.infer<typeof PinMemorySchema>;

export const SectionSchema = z.object({
  id: IdSchema,
  name: z.string(),
  /** Height in screens. Ignored while pinned: a pinned section's stage is one screen. */
  height: z.number().min(MIN_SECTION_HEIGHT).max(MAX_SECTION_HEIGHT),
  /** Screens of scrolling the section stays pinned for. 0 = not pinned. */
  pin: z.number().min(0).max(MAX_PIN),
  pinMemory: PinMemorySchema.optional(),
  background: ColorSchema,
  /** Elements, back to front. */
  elements: z.array(ElementSchema),
});
export type Section = z.infer<typeof SectionSchema>;
