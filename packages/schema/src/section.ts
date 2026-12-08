import { z } from 'zod';
import { ColorSchema, IdSchema } from './common';
import { ElementSchema } from './element';

// Page geometry (PAGE_WIDTH, SCREEN_HEIGHT, stageScreens, sectionScreens, stageHeight, pageMap)
// lives in page.ts.

export const MIN_SECTION_HEIGHT = 0.5;
export const MAX_SECTION_HEIGHT = 10;

export const MAX_PIN = 10;

export const SectionSchema = z.object({
  id: IdSchema,
  name: z.string(),
  /** Height in screens. Ignored while pinned: a pinned section's stage is one screen. */
  height: z.number().min(MIN_SECTION_HEIGHT).max(MAX_SECTION_HEIGHT),
  /** Screens of scrolling the section stays pinned for. 0 = not pinned. */
  pin: z.number().min(0).max(MAX_PIN),
  background: ColorSchema,
  /** Elements, back to front. */
  elements: z.array(ElementSchema),
});
export type Section = z.infer<typeof SectionSchema>;
