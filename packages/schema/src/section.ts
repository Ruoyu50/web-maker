import { z } from 'zod';
import { ColorSchema, IdSchema } from './common';
import { ElementSchema } from './element';

/** Design frame: one "screen" of the page is PAGE_WIDTH × SCREEN_HEIGHT design pixels. */
export const PAGE_WIDTH = 1440;
export const SCREEN_HEIGHT = 900;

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

type Sizing = Pick<Section, 'height' | 'pin'>;

/** Height of the section's visible stage, in screens. */
export const stageScreens = (s: Sizing) => (s.pin > 0 ? 1 : s.height);

/** Scroll length the section takes on the page, in screens (stage plus pinned stretch). */
export const sectionScreens = (s: Sizing) => (s.pin > 0 ? 1 + s.pin : s.height);

/** Stage height of a section in design pixels. */
export const stageHeight = (s: Sizing) => stageScreens(s) * SCREEN_HEIGHT;

/** Where each section starts on the page, in screens, and the page's total length. */
export function pageMap(sections: readonly Sizing[]): { starts: number[]; total: number } {
  const starts: number[] = [];
  let total = 0;
  for (const s of sections) {
    starts.push(total);
    total += sectionScreens(s);
  }
  return { starts, total };
}
