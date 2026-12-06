import { expect, type Page } from '@playwright/test';
import type { Project } from '@mg/schema';

type Mg = { useDocument: any; useUi: any };

/** Snapshot of editor state via the dev-only window.__mg hook. */
export async function state(page: Page): Promise<{ project: Project; selectedIds: string[]; sectionId: string; mode: string }> {
  return page.evaluate(() => {
    const mg = (window as unknown as { __mg: Mg }).__mg;
    const ui = mg.useUi.getState();
    return { project: mg.useDocument.getState().project, selectedIds: ui.selectedIds, sectionId: ui.sectionId, mode: ui.mode };
  });
}

export async function openEditor(page: Page) {
  await page.goto('/');
  await expect(page.locator('[data-testid=page-scroller] .mg-section')).toHaveCount(1);
}

/** Replace the document (keeps ids stable for the test). */
export async function load(page: Page, project: Project) {
  await page.evaluate((p) => {
    const mg = (window as unknown as { __mg: Mg }).__mg;
    mg.useDocument.getState().load(p);
    mg.useUi.getState().set({ sectionId: p.sections[0]!.id, selectedIds: [], sectionSelected: false });
  }, project);
  await expect(page.locator('[data-testid=page-scroller] .mg-section')).toHaveCount(project.sections.length);
}

/** Client coordinates of a point in a section's stage. */
export async function stagePoint(page: Page, sectionIndex: number, x: number, y: number) {
  return page.evaluate(
    ({ i, x, y }) => {
      const stage = document.querySelectorAll('.mg-stage')[i]!.getBoundingClientRect();
      const s = stage.width / 1440;
      return { x: stage.left + x * s, y: stage.top + y * s };
    },
    { i: sectionIndex, x, y },
  );
}

export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps = 8) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
}

export const scroller = (page: Page) => page.getByTestId('page-scroller');

export async function scrollTo(page: Page, top: number) {
  await scroller(page).evaluate((el, t) => {
    el.scrollTop = t;
  }, top);
}

/** Where a section's top is, in screens from the top of the viewport (negative = scrolled past). */
export async function sectionOffset(page: Page, index: number): Promise<number> {
  return scroller(page).evaluate((el, i) => {
    const sec = el.querySelectorAll('.mg-section')[i]!.getBoundingClientRect();
    const view = el.getBoundingClientRect();
    return (sec.top - view.top) / el.clientHeight;
  }, index);
}
