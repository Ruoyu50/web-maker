import { z } from 'zod';
import { ColorSchema, IdSchema } from './common';
import { ElementSchema } from './element';

/** Design frame: one "screen" of the page is PAGE_WIDTH × SCREEN_HEIGHT design pixels. */
export const PAGE_WIDTH = 1440;
export const SCREEN_HEIGHT = 900;

export const MIN_SECTION_HEIGHT = 0.5;
export const MAX_SECTION_HEIGHT = 10;

export const SectionSchema = z.object({
  id: IdSchema,
  name: z.string(),
  /** Height in screens. */
  height: z.number().min(MIN_SECTION_HEIGHT).max(MAX_SECTION_HEIGHT),
  background: ColorSchema,
  /** Elements, back to front. */
  elements: z.array(ElementSchema),
});
export type Section = z.infer<typeof SectionSchema>;

/** Stage height of a section in design pixels. */
export const stageHeight = (section: Pick<Section, 'height'>) => section.height * SCREEN_HEIGHT;
