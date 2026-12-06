import { expect, test, type Page } from '@playwright/test';
import { drag, drawShape, elements, openEditor, stageToPage, state } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => indexedDB.deleteDatabase('mg-tool'));
  await openEditor(page);
});

/** Draw rects and give each its own In track (not a batch), in drawing order. */
async function animatedRects(page: Page, xs: number[]) {
  for (const x of xs) await drawShape(page, 'r', [x, 300], [x + 200, 500]);
  await page.getByRole('tab', { name: 'Animate' }).click();
  for (const x of xs) {
    const p = await stageToPage(page, x + 100, 400);
    await page.mouse.click(p.x, p.y);
    await page.getByTestId('add-in').click();
  }
}

/** The play.html frame inside the page preview. */
async function playFrame(page: Page) {
  await expect(page.getByTestId('page-preview')).toBeVisible();
  await expect.poll(() => page.frames().find((f) => f.url().includes('play.html'))?.evaluate(() => '__mgPage' in window)).toBe(true);
  return page.frames().find((f) => f.url().includes('play.html'))!;
}

test('section template: pick it in the inspector, then the page preview plays it', async ({ page }) => {
  await animatedRects(page, [200, 800]);
  await page.keyboard.press('Escape'); // nothing selected → section settings on the Design tab
  await page.getByRole('tab', { name: 'Design' }).click();
  const template = page.getByTestId('field-template').locator('select');
  await template.selectOption('scrollPinned');
  await expect(page.getByTestId('field-scroll-length')).toBeVisible();
  await template.selectOption('click');
  await expect(page.getByTestId('template-hint')).toContainText('click');
  await expect(page.getByTestId('field-scroll-length')).toHaveCount(0);
  expect((await state(page)).project.sections[0]!.template).toBe('click');

  await page.getByTestId('preview').click();
  const frame = await playFrame(page);
  const step = () => frame.evaluate(() => (window as any).__mgPage.sections[0].stepIndex());
  await expect.poll(step).toBe(0);
  await frame.locator('.mg-frame').click();
  await expect.poll(step).toBe(1);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(step).toBe(0);

  // The section timeline view is one click away.
  await page.getByTestId('preview-mode-section').click();
  await expect(page.getByTestId('stage-player')).toBeAttached();
  await page.getByTestId('preview-mode-page').click();
  const again = await playFrame(page);
  // Esc inside the page closes the preview too.
  await again.locator('body').press('Escape');
  await expect(page.getByTestId('preview-overlay')).toHaveCount(0);
});

test('page preview shows every section and starts at the current one', async ({ page }) => {
  await animatedRects(page, [200]);
  await page.getByTestId('add-section').click();
  await expect.poll(async () => (await state(page)).project.sections.length).toBe(2);
  await page.getByTestId('preview').click();
  const frame = await playFrame(page);
  await expect(frame.locator('.mg-section')).toHaveCount(2);
  // The new section is current, so the preview opens scrolled to it.
  await expect.poll(() => frame.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test('timeline: Alt-drag moves only that bar; a plain drag moves the later ones too', async ({ page }) => {
  await animatedRects(page, [200, 800, 1400]);
  await page.getByTestId('timeline-toggle').click();
  const rows = page.getByTestId('timeline-row');
  await expect(rows).toHaveCount(3);
  /** Each element's In delay, in drawing order. */
  const starts = async () => (await elements(page)).map((e) => e.tracks[0]!.timing.offset);

  const laneBox = (await rows.nth(0).locator('.tl-row__lane').boundingBox())!;
  const total = 3; // 3 × 0.8 s = 2.4 s → 3 s shown
  const bar = (await rows.nth(0).getByTestId('timeline-bar').boundingBox())!;
  const from = { x: bar.x + 10, y: bar.y + bar.height / 2 };
  const to = { x: from.x + laneBox.width / total, y: from.y };
  const lefts = () => rows.evaluateAll((rs) => rs.map((r) => (r.querySelector('[data-testid=timeline-bar]') as HTMLElement).style.left));
  const before = await lefts();

  await page.keyboard.down('Alt');
  await drag(page, from, to);
  await page.keyboard.up('Alt');
  let [a, b, c] = await starts();
  expect(a).toBeCloseTo(1, 1);
  expect(b).toBeCloseTo(-a, 5); // the next one compensates…
  expect(c).toBe(0); // …so the third doesn't move either
  const after = await lefts();
  expect(after[0]).not.toBe(before[0]);
  expect(after.slice(1)).toEqual(before.slice(1));

  // Undo, then a plain drag: everything after it follows.
  await page.keyboard.press('ControlOrMeta+z');
  await drag(page, from, to);
  [a, b, c] = await starts();
  expect(a).toBeCloseTo(1, 1);
  expect([b, c]).toEqual([0, 0]);
  expect((await lefts()).slice(1)).not.toEqual(before.slice(1));
});
