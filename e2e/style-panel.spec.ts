import { expect, test, type Page } from '@playwright/test';
import { openEditor } from './helpers';

const panel = (page: Page) => page.getByTestId('page-panel');

/** Everything the panel offers: font, three type sizes, palette. */
const controls = (page: Page) => [
  panel(page).getByRole('combobox'),
  page.getByTestId('field-size-h1'),
  page.getByTestId('field-size-h2'),
  page.getByTestId('field-size-body'),
  panel(page).locator('.field--palette'),
];

async function openStyle(page: Page) {
  await openEditor(page);
  await expect(page.getByTestId('page-settings')).toHaveText('Style');
  await page.getByTestId('page-settings').click();
  await expect(panel(page)).toContainText('Page style');
}

const scrollSize = (page: Page) => panel(page).evaluate((el) => ({ content: el.scrollHeight, visible: el.clientHeight }));

for (const height of [900, 720]) {
  test(`the style panel shows everything without scrolling, ${height} px window`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height });
    await openStyle(page);
    const { content, visible } = await scrollSize(page);
    expect(content).toBeLessThanOrEqual(visible);
    for (const c of controls(page)) await expect(c).toBeInViewport({ ratio: 1 });
  });
}

test('in a very short window the style panel stays inside and scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 220 });
  await openStyle(page);
  const box = (await panel(page).boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(220);
  const { content, visible } = await scrollSize(page);
  expect(content).toBeGreaterThan(visible);
  // The wheel reaches the palette at the end.
  const palette = panel(page).locator('.field--palette');
  await expect(palette).not.toBeInViewport({ ratio: 1 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 1000);
  await expect(palette).toBeInViewport({ ratio: 1 });
});
