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
      const stage = document.querySelectorAll('.mg-section > .mg-frame > .mg-stage')[i]!.getBoundingClientRect();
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

/** One screen of the page and the empty space above it, in CSS px (in Edit the page is drawn smaller). */
export async function pageSize(page: Page): Promise<{ screen: number; top: number }> {
  return scroller(page).evaluate((el) => {
    const style = getComputedStyle(el.querySelector('.mg-page')!);
    return { screen: parseFloat(style.getPropertyValue('--mg-vh')), top: parseFloat(style.paddingTop) };
  });
}

/** Scroll position in screens. */
export const scrolled = async (page: Page) => (await scroller(page).evaluate((el) => el.scrollTop)) / (await pageSize(page)).screen;

export async function scrollScreens(page: Page, screens: number) {
  await scrollTo(page, (await pageSize(page)).screen * screens);
}

/** Where a section's top is, in screens from the top of the page's place (negative = scrolled past). */
export async function sectionOffset(page: Page, index: number): Promise<number> {
  const { screen, top } = await pageSize(page);
  const y = await scroller(page).evaluate((el, i) => el.querySelectorAll('.mg-section')[i]!.getBoundingClientRect().top - el.getBoundingClientRect().top, index);
  return (y - top) / screen;
}
