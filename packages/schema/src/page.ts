/*
 * Page geometry. Kept free of zod (and of any other runtime dependency) so the exported page's
 * runtime can import it without pulling the validation code into the single HTML file.
 */

/** Design frame: one "screen" of the page is PAGE_WIDTH × SCREEN_HEIGHT design pixels. */
export const PAGE_WIDTH = 1440;
export const SCREEN_HEIGHT = 900;

/** The two section fields that decide how much of the page it takes. */
export interface SectionSizing {
  /** Height in screens (ignored while pinned). */
  height: number;
  /** Screens of scrolling the section stays pinned for; 0 = not pinned. */
  pin: number;
}

/** Height of the section's visible stage, in screens. */
export const stageScreens = (s: SectionSizing) => (s.pin > 0 ? 1 : s.height);

/** Scroll length the section takes on the page, in screens (stage plus pinned stretch). */
export const sectionScreens = (s: SectionSizing) => (s.pin > 0 ? 1 + s.pin : s.height);

/** Stage height of a section in design pixels. */
export const stageHeight = (s: SectionSizing) => stageScreens(s) * SCREEN_HEIGHT;

/** Where each section starts on the page, in screens, and the page's total length. */
export function pageMap(sections: readonly SectionSizing[]): { starts: number[]; total: number } {
  const starts: number[] = [];
  let total = 0;
  for (const s of sections) {
    starts.push(total);
    total += sectionScreens(s);
  }
  return { starts, total };
}
