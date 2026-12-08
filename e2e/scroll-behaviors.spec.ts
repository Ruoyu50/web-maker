import { expect, test, type Page } from '@playwright/test';
import { createEllipse, createProject, createRect, createSection, createText, type Project } from '@mg/schema';
import { drag, load, openEditor, scroller, stagePoint, state } from './helpers';

/** Hero, a section pinned for 2 screens with a ball that moves across it, a grid, an outro. */
function page3(): Project {
  const p = createProject('Balls');
  const hero = createSection('Hero');
  hero.elements.push(createText({ text: 'Three Orange Balls', role: 'h1', x: 120, y: 300 }));
  const gather = createSection('Gather', { pin: 2 });
  const ball = createEllipse({ name: 'Ball', x: 620, y: 350, width: 200, height: 200 });
  ball.move = { start: { dx: -400, dy: 0, scale: 1, rotate: 0, opacity: 1, color: null }, from: 0, to: 2 };
  ball.feel = { preset: 'custom', duration: 0.05, ease: 'linear' };
  gather.elements.push(ball);
  const grid = createSection('Grid', { height: 2, background: '#D9D4C7' });
  for (let i = 0; i < 3; i++) {
    const card = createRect({ name: `Card ${i}`, x: 120 + i * 420, y: 200, width: 360, height: 500, radius: 40 });
    card.appear = { type: 'pop', stagger: true, fadeOut: null };
    grid.elements.push(card);
  }
  p.sections = [hero, gather, grid, createSection('Outro', { background: '#111111' })];
  return p;
}

const ballId = (p: Project) => p.sections[1]!.elements[0]!.id;

/** The ball's left edge in design px (from its on-screen box), and the pinned stage's top. */
async function measure(page: Page, id: string) {
  return page.evaluate((id) => {
    const node = document.querySelector(`[data-mg-el="${id}"]`)!.getBoundingClientRect();
    const stage = document.querySelectorAll('.mg-stage')[1]!.getBoundingClientRect();
    const scroller = document.querySelector('[data-testid=page-scroller]')!.getBoundingClientRect();
    const s = stage.width / 1440;
    return { x: Math.round((node.left - stage.left) / s), stageTop: Math.round(stage.top - scroller.top) };
  }, id);
}

async function scrollScreens(page: Page, screens: number) {
  await scroller(page).evaluate((el, n) => (el.scrollTop = el.clientHeight * n), screens);
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('a pinned section stays put while its move plays, and reverses on scroll up', async ({ page }) => {
  const p = page3();
  await load(page, p);
  await page.keyboard.press('Tab');
  const id = ballId(p);
  const at = async (screens: number) => {
    await scrollScreens(page, screens);
    await expect.poll(async () => (await measure(page, id)).x, { timeout: 3000 }).toBe(Math.round(620 - 400 * (1 - Math.min(1, Math.max(0, (screens - 1) / 2)))));
    return measure(page, id);
  };
  // Gather starts at screen 1 and stays pinned for 2 screens.
  expect(await at(1)).toEqual({ x: 220, stageTop: 0 });
  expect(await at(2)).toEqual({ x: 420, stageTop: 0 });
  expect(await at(3)).toEqual({ x: 620, stageTop: 0 });
  // Back up: the same poses in reverse.
  expect(await at(2)).toEqual({ x: 420, stageTop: 0 });
  expect(await at(1.5)).toEqual({ x: 320, stageTop: 0 });
  // Leaving Preview shows the normal (end) pose again.
  await page.keyboard.press('Tab');
  expect((await measure(page, id)).x).toBe(620);
});

test('staggered cards pop in as they enter; reduced motion keeps moves still', async ({ page }) => {
  const p = page3();
  await load(page, p);
  await page.keyboard.press('Tab');
  const opacities = () =>
    page.evaluate((ids) => ids.map((id) => Number(getComputedStyle(document.querySelector(`[data-mg-el="${id}"]`)!).opacity)), p.sections[2]!.elements.map((e) => e.id));
  expect(await opacities()).toEqual([0, 0, 0]);
  await scrollScreens(page, 4);
  await expect.poll(opacities, { timeout: 4000 }).toEqual([1, 1, 1]);

  await page.keyboard.press('Tab');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await scrollScreens(page, 1);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  // Reduced motion: no movement, the ball is already where it ends.
  expect((await measure(page, ballId(p))).x).toBe(620);
});

test('the scroll ruler shows sections, jumps on click, and edits a move range', async ({ page }) => {
  const p = page3();
  await load(page, p);
  const ruler = page.getByTestId('scroll-ruler');
  await expect(ruler.getByTestId('ruler-section')).toHaveText(['Hero', 'Gather', 'Grid', 'Outro']);
  await expect(ruler.getByTestId('ruler-pin')).toHaveText('Pinned 2');

  // Page = 1 + 3 + 2 + 1 = 7 screens. Click at 4/7 of the track: the window's top goes to screen 4.
  const track = (await ruler.locator('.ruler__track').boundingBox())!;
  await page.mouse.click(track.x + 20, track.y + (track.height * 4) / 7);
  const screens = await scroller(page).evaluate((el) => el.scrollTop / el.clientHeight);
  expect(screens).toBeCloseTo(4, 1);

  // Drag the bar's end up by one screen: the move ends at 1 instead of 2.
  const bar = ruler.getByTestId('ruler-bar');
  await bar.hover();
  const end = (await bar.locator('[data-edge=to]').boundingBox())!;
  const from = { x: end.x + end.width / 2, y: end.y + end.height / 2 };
  await drag(page, from, { x: from.x, y: from.y - track.height / 7 });
  const s = await state(page);
  expect(s.selectedIds).toEqual([ballId(p)]);
  expect(s.project.sections[1]!.elements[0]!.move).toMatchObject({ from: 0, to: 1 });
  await page.keyboard.press('ControlOrMeta+z');
  expect((await state(page)).project.sections[1]!.elements[0]!.move).toMatchObject({ to: 2 });
});

test('behaviors from the panel: pin, appear, move with a start pose, feel', async ({ page }) => {
  const p = createProject('Panel');
  p.sections.push(createSection('Two'));
  p.sections[1]!.elements.push(createEllipse({ x: 620, y: 350, width: 200, height: 200 }));
  await load(page, p);
  const panel = page.getByTestId('floating-panel');

  // Pin section Two.
  await scrollScreens(page, 1);
  await page.getByTestId('section-chip').nth(1).click();
  await panel.getByTestId('field-pin').check();
  let s = await state(page);
  expect(s.project.sections[1]).toMatchObject({ pin: 2, height: 1 });
  await expect(page.getByTestId('ruler-pin')).toHaveText('Pinned 2');

  // Select the ball; Appear = Pop, staggered.
  await page.locator(`[data-mg-el="${p.sections[1]!.elements[0]!.id}"]`).click();
  await panel.getByTestId('field-appear').locator('select').selectOption('pop');
  await panel.getByTestId('field-stagger').check();
  // Move while scrolling: on → straight into "Set start pose", range = the pinned stretch.
  // (click, not check(): the panel switches to the start-pose fields at once)
  await panel.getByTestId('field-move').click();
  s = await state(page);
  const ball = s.project.sections[1]!.elements[0]!;
  expect(ball.appear).toEqual({ type: 'pop', stagger: true, fadeOut: null });
  expect(ball.move).toMatchObject({ from: 0, to: 2, start: { dx: 0, dy: 200 } });
  await expect(page.getByTestId('start-pose-fields')).toBeVisible();
  await expect(page.getByTestId('pose-ghost')).toBeVisible();

  // Dragging now moves the start pose, not the element (from the posed spot, 200 px lower).
  await drag(page, await stagePoint(page, 1, 720, 650), await stagePoint(page, 1, 420, 450));
  s = await state(page);
  const moved = s.project.sections[1]!.elements[0]!;
  expect(moved.x).toBe(620);
  expect(moved.move!.start.dx).toBeCloseTo(-300, -1);
  expect(moved.move!.start.dy).toBeCloseTo(0, -1);
  await page.getByTestId('field-start-scale').locator('input').fill('50');
  await page.keyboard.press('Enter');
  expect((await state(page)).project.sections[1]!.elements[0]!.move!.start.scale).toBe(0.5);

  // Done → the normal panel; Feel = Heavy (a moving element isn't offered Bouncy), then a custom duration.
  await page.keyboard.press('Escape');
  await expect(panel.getByTestId('scroll-fields')).toBeVisible();
  const feel = panel.getByTestId('field-feel').locator('select');
  await expect(feel.locator('option')).toHaveText(['Smooth', 'Snappy', 'Heavy']);
  await feel.selectOption('heavy');
  expect((await state(page)).project.sections[1]!.elements[0]!.feel).toEqual({ preset: 'heavy', duration: 1.4, ease: 'power3.inOut' });
  await panel.locator('summary', { hasText: 'Advanced' }).click();
  await panel.getByTestId('field-duration').locator('input').fill('2');
  await page.keyboard.press('Enter');
  expect((await state(page)).project.sections[1]!.elements[0]!.feel).toMatchObject({ preset: 'custom', duration: 2 });
});

test('dragging an element near the bottom edge scrolls the page along', async ({ page }) => {
  const p = createProject('Tall');
  p.sections[0]!.height = 3;
  const box = createRect({ x: 600, y: 200, width: 200, height: 200 });
  p.sections[0]!.elements.push(box);
  await load(page, p);
  const view = (await scroller(page).boundingBox())!;
  const start = await stagePoint(page, 0, 700, 300);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, view.y + view.height - 10, { steps: 6 });
  // Hold near the edge: the page keeps scrolling and the box comes along.
  await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop), { timeout: 3000 }).toBeGreaterThan(300);
  await page.mouse.up();
  const el = (await state(page)).project.sections[0]!.elements[0]!;
  expect(el.y).toBeGreaterThan(400);
  // Still under the pointer: the grab point (100 px into the box) is near the bottom edge.
  const grab = await stagePoint(page, 0, el.x + 100, el.y + 100);
  expect(Math.abs(grab.y - (view.y + view.height - 10))).toBeLessThan(30);
});
