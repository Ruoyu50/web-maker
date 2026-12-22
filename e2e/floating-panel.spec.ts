import { expect, test, type Page } from '@playwright/test';
import { createProject, createRect } from '@mg/schema';
import { load, openEditor, stagePoint, state } from './helpers';

const panel = (page: Page) => page.getByTestId('floating-panel');

/** Open the editor with one selected rectangle, in a window of this height. */
async function selectRect(page: Page, height: number) {
  await page.setViewportSize({ width: 1280, height });
  await openEditor(page);
  const p = createProject('Panel');
  p.sections[0]!.elements.push(createRect({ x: 200, y: 200, width: 240, height: 240 }));
  await load(page, p);
  const at = await stagePoint(page, 0, 320, 320);
  await page.mouse.click(at.x, at.y);
  await expect(panel(page)).toBeVisible();
}

/** How far the panel sticks out of the canvas, above or below (0 = inside). */
const overflow = (page: Page) =>
  panel(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    const c = document.querySelector('[data-testid=canvas]')!.getBoundingClientRect();
    return Math.max(0, Math.round(c.top - r.top), Math.round(r.bottom - c.bottom));
  });
const expectInside = (page: Page) => expect.poll(() => overflow(page)).toBe(0);

/** Count how often the panel is repositioned from now on. */
async function countMoves(page: Page) {
  await panel(page).evaluate((el) => {
    const w = window as unknown as { moves: number };
    w.moves = 0;
    let top = (el as HTMLElement).style.top;
    new MutationObserver(() => {
      if ((el as HTMLElement).style.top !== top) w.moves++;
      top = (el as HTMLElement).style.top;
    }).observe(el, { attributes: true, attributeFilter: ['style'] });
  });
  return () => page.evaluate(() => (window as unknown as { moves: number }).moves);
}

/** Turn the scroll options on through the panel; it must stay inside after every step. */
async function openEverything(page: Page) {
  const p = panel(page);
  await p.getByTestId('field-appear').locator('select').selectOption('rise');
  await expectInside(page);
  await p.getByTestId('field-stagger').click();
  await p.getByTestId('field-fade-out').click();
  await expect(p.getByTestId('field-fade-out-at')).toBeVisible();
  await expectInside(page);
  // Turning Move on goes to the start pose fields; Done comes back to the taller panel.
  await p.getByTestId('field-move').click();
  await expect(p.getByTestId('start-pose-fields')).toBeVisible();
  await expectInside(page);
  await p.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(p.getByTestId('field-move-from')).toBeVisible();
  await expectInside(page);
  await p.locator('summary', { hasText: 'Advanced' }).click();
  await expect(p.getByTestId('field-ease')).toBeVisible();
  await expectInside(page);
}

test('with every scroll option and Advanced open, the end of the panel is visible and clickable at 720 px', async ({ page }) => {
  await selectRect(page, 720);
  await openEverything(page);
  const del = page.getByTestId('delete-element');
  await expect(del).toBeInViewport({ ratio: 1 });
  // A plain mouse click: no automatic scrolling to the button.
  const box = (await del.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  expect((await state(page)).project.sections[0]!.elements).toHaveLength(0);
});

test('a panel taller than the canvas stays inside and scrolls to its end', async ({ page }) => {
  await selectRect(page, 400);
  await openEverything(page);
  const size = await panel(page).evaluate((el) => ({ content: el.scrollHeight, visible: el.clientHeight }));
  expect(size.content).toBeGreaterThan(size.visible);
  const box = (await panel(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 12);
  await page.mouse.wheel(0, 2000);
  const del = page.getByTestId('delete-element');
  await expect(del).toBeInViewport({ ratio: 1 });
  await expectInside(page);
});

test('the panel moves once when it grows, and stays hidden while dragging', async ({ page }) => {
  await selectRect(page, 720);
  await openEverything(page);
  const summary = panel(page).locator('summary', { hasText: 'Advanced' });
  await summary.click();
  await expect(page.getByTestId('field-ease')).toBeHidden();
  await page.waitForTimeout(200);
  const moves = await countMoves(page);
  await summary.click();
  await expectInside(page);
  await page.waitForTimeout(400);
  expect(await moves()).toBe(1);

  // Dragging the element hides the panel, as before; it comes back inside and stays put.
  const from = await stagePoint(page, 0, 320, 320);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 120, { steps: 6 });
  await expect(panel(page)).toBeHidden();
  await page.mouse.up();
  await expect(panel(page)).toBeVisible();
  await expectInside(page);
  const after = await countMoves(page);
  await page.waitForTimeout(400);
  expect(await after()).toBe(0);
});
