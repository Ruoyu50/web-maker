import { pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { createEllipse, createRect } from '@mg/schema';
import { ballPage, dragStage, load, openEditor, places, scrollScreens, selection, stagePoint, undoSteps } from './helpers';

/** The ball page with nothing selected, at its pinned section, plus a card without moves. */
async function open(page: Page) {
  await openEditor(page);
  const p = ballPage({ enter: true, leave: true });
  p.sections[1]!.elements.push(createRect({ name: 'Card', x: 100, y: 100, width: 100, height: 100 }));
  await load(page, p);
  await scrollScreens(page, 1);
}
const move = async (page: Page, x: number, y: number, steps = 1) => {
  const p = await stagePoint(page, 1, x, y);
  await page.mouse.move(p.x, p.y, { steps });
};
const band = async (page: Page, from: [number, number], to: [number, number]) => {
  await move(page, ...from);
  await page.mouse.down();
  await move(page, ...to, 5);
  await page.mouse.up();
};
const hints = (page: Page) => page.getByTestId('motion-path-hint');
const ghosts = (page: Page) => page.locator('[data-mg-ghost]');

test('unselected: a filled dot for Enter and a hollow one for Leave; selected: the full ghosts', async ({ page }) => {
  await open(page);
  const [enter, leave] = [page.getByTestId('dot-enter'), page.getByTestId('dot-leave')];
  await expect(enter).toHaveCount(1);
  await expect(leave).toHaveCount(1);
  await expect(ghosts(page)).toHaveCount(0);
  await expect(page.getByTestId('motion-path')).toHaveCount(0);
  // In the middle of the ghost's place, small to see and larger to press.
  for (const [dot, x] of [[enter, -140], [leave, 1580]] as const) {
    const [b, at] = [(await dot.boundingBox())!, await stagePoint(page, 1, x, 450)];
    expect(Math.abs(b.x + b.width / 2 - at.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.y + b.height / 2 - at.y)).toBeLessThanOrEqual(1);
    const mark = (await dot.locator('span').boundingBox())!;
    expect(mark.width).toBeLessThan(9);
    expect(b.width).toBeGreaterThan(mark.width * 2);
  }
  const fill = (dot: typeof enter) => dot.locator('span').evaluate((n) => getComputedStyle(n).backgroundColor);
  expect(await fill(enter)).not.toBe('rgba(0, 0, 0, 0)');
  expect(await fill(leave)).toBe('rgba(0, 0, 0, 0)');

  await move(page, 720, 450);
  await page.mouse.down();
  await page.mouse.up();
  await expect(enter).toHaveCount(0);
  await expect(leave).toHaveCount(0);
  await expect(ghosts(page)).toHaveCount(2);
  await expect(page.locator('.ghost--hint')).toHaveCount(0);
  await expect(page.getByTestId('motion-path')).toHaveCount(2);
});

test('hovering the element or a dot shows its ghosts faintly; not while dragging or drawing a marquee', async ({ page }) => {
  await open(page);
  for (const [x, y] of [[720, 450], [-140, 450], [1583, 453]] as const) {
    await move(page, x, y);
    await expect(hints(page)).toHaveCount(2);
    await expect(page.locator('.ghost--hint')).toHaveCount(2);
    expect(await selection(page)).toEqual([]);
    await move(page, 400, 800);
    await expect(hints(page)).toHaveCount(0);
    await expect(ghosts(page)).toHaveCount(0);
  }
  // Dragging the card across the ball and a dot.
  await move(page, 150, 150);
  await page.mouse.down();
  for (const x of [720, 1580]) {
    await move(page, x, 450, 4);
    await expect(ghosts(page)).toHaveCount(0);
  }
  await page.mouse.up();
  await page.getByTestId('undo').click();
  // A marquee that passes near the ball without touching it.
  await move(page, 400, 800);
  await page.mouse.down();
  await move(page, 500, 700, 4);
  await expect(ghosts(page)).toHaveCount(0);
  await page.mouse.up();
  // With a drawing tool.
  await page.keyboard.press('r');
  await move(page, 720, 450);
  await expect(ghosts(page)).toHaveCount(0);
});

test('a dot selects its ghost, or drags it right away', async ({ page }) => {
  await open(page);
  await move(page, 1586, 455); // beside the dot itself
  await page.mouse.down();
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Ball leave']);
  await expect(page.getByTestId('pose-fields')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  expect(await selection(page)).toEqual([]);

  const before = await places(page);
  const steps = await undoSteps(page);
  await dragStage(page, [-140, 450], [-40, 250]);
  const now = await places(page);
  expect(await selection(page)).toEqual(['Ball enter']);
  expect(Math.abs(now.enter!.x - before.enter!.x - 100)).toBeLessThanOrEqual(3);
  expect(Math.abs(now.enter!.y - before.enter!.y + 200)).toBeLessThanOrEqual(3);
  expect({ ...now, enter: 0 }).toEqual({ ...before, enter: 0 });
  expect(await undoSteps(page)).toBe(steps + 1);
});

test('an element or a handle over a dot comes first', async ({ page }) => {
  await openEditor(page);
  const p = ballPage({ enter: true, leave: true });
  const [ball] = p.sections[1]!.elements;
  ball!.enter!.pose.dx = -420; // its dot is at (300, 450)
  ball!.leave!.pose.dx = 380; // and this one at (1100, 450)
  p.sections[1]!.elements.push(createRect({ name: 'Card', x: 250, y: 400, width: 100, height: 100 }), createRect({ name: 'Corner', x: 1100, y: 450, width: 100, height: 100 }));
  await load(page, p);
  await scrollScreens(page, 1);
  await move(page, 300, 450);
  await expect(ghosts(page)).toHaveCount(0);
  await page.mouse.down();
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Card']);

  await move(page, 1150, 500);
  await page.mouse.down();
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Corner']);
  const before = await places(page);
  await dragStage(page, [1098, 448], [1050, 400]);
  expect(await selection(page)).toEqual(['Corner']);
  expect(await places(page)).toEqual(before);
  const corner = await page.evaluate(() => (window as any).__mg.useDocument.getState().project.sections[1].elements[2]);
  expect(corner.width).toBeGreaterThan(130);
});

test('a dot stays within reach when the middle of its ghost is out of the canvas', async ({ page }) => {
  await openEditor(page);
  const p = ballPage({ enter: true });
  Object.assign(p.sections[1]!.elements[0]!.enter!.pose, { dx: -1500, scale: 3 });
  await load(page, p);
  await scrollScreens(page, 1);
  await page.getByTestId('dot-enter').click();
  expect(await selection(page)).toEqual(['Ball enter']);
});

test('a marquee may start outside the page on any side, takes what it touches, and dots stand for ghosts', async ({ page }) => {
  await open(page);
  // From the left, just touching the edge of the ball: the ball and its Enter dot.
  await band(page, [-270, 300], [630, 460]);
  expect(await selection(page)).toEqual(['Ball', 'Ball enter']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // From the right, only over the Leave dot, not over all of the ghost's place.
  await band(page, [1680, 420], [1560, 480]);
  expect(await selection(page)).toEqual(['Ball leave']);
  await expect(page.getByTestId('ghost-enter')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // Over the ghost's place but not over the dot: nothing.
  await band(page, [1680, 300], [1500, 400]);
  expect(await selection(page)).toEqual([]);

  // From above the first section and from below the last.
  const q = ballPage({ enter: true });
  q.sections[0]!.elements.push(createEllipse({ name: 'Top', x: 100, y: 20, width: 100, height: 100 }));
  q.sections[2]!.elements.push(createEllipse({ name: 'Bottom', x: 100, y: 780, width: 100, height: 100 }));
  await load(page, q);
  const canvas = (await page.getByTestId('canvas').boundingBox())!;
  for (const [name, section, screens, y, end] of [['Top', 0, 0, canvas.y + 6, 60], ['Bottom', 2, 99, canvas.y + canvas.height - 6, 840]] as const) {
    await scrollScreens(page, screens);
    const [a, b] = [await stagePoint(page, section, -60, 0), await stagePoint(page, section, 130, end)];
    await page.mouse.move(a.x, y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.mouse.up();
    expect(await selection(page)).toEqual([name]);
  }
});

test('Preview and the exported page have no dots', async ({ page }, testInfo) => {
  await open(page);
  await expect(page.getByTestId('dot-enter')).toHaveCount(1);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
  await page.keyboard.press('Tab');
  await expect(page.locator('.overlay, .overlay__dot')).toHaveCount(0);
  await move(page, 720, 450);
  await expect(ghosts(page)).toHaveCount(0);
  const file = testInfo.outputPath('ball.html');
  await download.saveAs(file);
  await page.goto(pathToFileURL(file).href);
  await expect(page.locator('.mg-section')).toHaveCount(3);
  await expect(page.locator('.overlay__dot, [data-mg-ghost]')).toHaveCount(0);
});
