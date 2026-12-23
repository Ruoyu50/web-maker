import { pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { createEllipse, createProject, createRect, createSection, neutralPose, type Element, type Move, type Project } from '@mg/schema';
import { drag, load, openEditor, scrolled, scrollScreens, stagePoint, state } from './helpers';

type Phases = { enter?: boolean; leave?: boolean };

/** A blank screen, a section pinned for 3 with a 200 × 200 ball in its middle, another blank screen. */
function ballPage({ enter, leave }: Phases): Project {
  const p = createProject('Ball');
  const pinned = createSection('Pinned', { pin: 3, background: '#D9D4C7' });
  const ball = createEllipse({ name: 'Ball', x: 620, y: 350, width: 200, height: 200 });
  ball.feel = { preset: 'custom', duration: 0.05, ease: 'linear' };
  if (enter) ball.enter = { pose: { ...neutralPose(), dx: -860 }, from: 0, to: 1, clearWindow: true };
  if (leave) ball.leave = { pose: { ...neutralPose(), dx: 860 }, from: 2, to: 3, clearWindow: true };
  pinned.elements.push(ball);
  p.sections.push(pinned, createSection('End'));
  return p;
}

const ball = async (page: Page): Promise<Element> => (await state(page)).project.sections[1]!.elements[0]!;
/** Everything a drag could change: the element's place, and each pose's place on the page. */
async function places(page: Page) {
  const el = await ball(page);
  const at = (m: Move | null) => m && { x: el.x + m.pose.dx, y: el.y + m.pose.dy };
  return { home: { x: el.x, y: el.y }, enter: at(el.enter), leave: at(el.leave) };
}
const undoSteps = (page: Page) => page.evaluate(() => (window as any).__mg.useDocument.getState().past.length as number);

/** Open the ball page at its pinned section with the ball selected. */
async function openBall(page: Page, phases: Phases = { enter: true, leave: true }) {
  await openEditor(page);
  await load(page, ballPage(phases));
  await scrollScreens(page, 1);
  await page.mouse.click(...(Object.values(await stagePoint(page, 1, 720, 450)) as [number, number]));
  await expect(page.getByTestId('selection-frame')).toBeVisible();
}

/** Drag from one point of the pinned stage to another, without snapping. */
async function dragStage(page: Page, from: [number, number], to: [number, number]) {
  await page.keyboard.down('ControlOrMeta');
  await drag(page, await stagePoint(page, 1, ...from), await stagePoint(page, 1, ...to));
  await page.keyboard.up('ControlOrMeta');
}

test('dragging the element, the Enter ghost or the Leave ghost moves only that one, one undo step each', async ({ page }) => {
  await openBall(page);
  await expect(page.getByTestId('ghost-tag-enter')).toHaveText('Enter');
  await expect(page.getByTestId('ghost-tag-leave')).toHaveText('Leave');
  await expect(page.getByTestId('motion-path')).toHaveCount(2);
  let before = await places(page);
  const steps = await undoSteps(page);
  const near = (a: { x: number; y: number }, x: number, y: number) => {
    expect(Math.abs(a.x - x)).toBeLessThanOrEqual(3);
    expect(Math.abs(a.y - y)).toBeLessThanOrEqual(3);
  };

  await dragStage(page, [720, 450], [820, 550]);
  let now = await places(page);
  near(now.home, 720, 450);
  expect({ ...now, home: before.home }).toEqual(before);

  before = now;
  await dragStage(page, [-140, 450], [-100, 250]);
  now = await places(page);
  near(now.enter!, -200, 150);
  expect({ ...now, enter: before.enter }).toEqual(before);

  before = now;
  await dragStage(page, [1580, 450], [1300, 700]);
  now = await places(page);
  near(now.leave!, 1200, 600);
  expect({ ...now, leave: before.leave }).toEqual(before);

  expect(await undoSteps(page)).toBe(steps + 3);
  await page.getByTestId('undo').click();
  expect(await places(page)).toEqual(before);
  await page.getByTestId('undo').click();
  await page.getByTestId('undo').click();
  expect(await places(page)).toEqual({ home: { x: 620, y: 350 }, enter: { x: -240, y: 350 }, leave: { x: 1480, y: 350 } });
});

test('ghosts go fully outside the page on every side, stay after a reload and can be dragged back', async ({ page }) => {
  await openBall(page);
  const box = (testId: string) => page.getByTestId(testId).boundingBox();
  const surface = (await page.getByTestId('canvas').boundingBox())!;
  const [tl, br] = [await stagePoint(page, 1, 0, 0), await stagePoint(page, 1, 1440, 900)];
  const overlap = async (testId: string) => {
    const b = (await box(testId))!;
    // Out of the page, but a part to grab is still on the canvas.
    const onCanvas = b.x < surface.x + surface.width - 10 && b.x + b.width > surface.x + 10 && b.y < surface.y + surface.height - 10 && b.y + b.height > surface.y + 10;
    return { onCanvas, onPage: b.x < br.x - 1 && b.x + b.width > tl.x + 1 && b.y < br.y - 1 && b.y + b.height > tl.y + 1 };
  };

  // Far past every edge of the canvas: it stops while there is still something to grab.
  const center = { x: (tl.x + br.x) / 2, y: (tl.y + br.y) / 2 };
  const grab = async (testId: string) => {
    const b = (await box(testId))!;
    const x = (Math.max(b.x, surface.x) + Math.min(b.x + b.width, surface.x + surface.width)) / 2;
    const y = (Math.max(b.y, surface.y) + Math.min(b.y + b.height, surface.y + surface.height)) / 2;
    return { x, y };
  };
  for (const to of [{ x: center.x, y: 0 }, { x: 0, y: center.y }, { x: center.x, y: 899 }, { x: 1439, y: center.y }]) {
    await drag(page, await grab('ghost-enter'), to, 12);
    expect(await overlap('ghost-enter')).toEqual({ onCanvas: true, onPage: false });
  }
  await drag(page, await grab('ghost-enter'), { x: 0, y: center.y }, 12);
  expect(await overlap('ghost-enter')).toEqual({ onCanvas: true, onPage: false });
  const dx = (await ball(page)).enter!.pose.dx;
  expect(dx).toBeLessThan(-820);

  // Saved, and there again after a reload.
  await expect(page.locator('.topbar__save')).toHaveText('Saved');
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.locator('.mg-section')).toHaveCount(3);
  await scrollScreens(page, 1);
  expect((await ball(page)).enter!.pose.dx).toBe(dx);
  await page.mouse.click(...(Object.values(await stagePoint(page, 1, 720, 450)) as [number, number]));
  await expect(page.getByTestId('ghost-enter')).toBeVisible();

  // In Preview it is out of sight at first and comes in from outside.
  await page.keyboard.press('Tab');
  const seen = () => page.locator('[data-mg-el]').evaluate((n) => ({ left: n.getBoundingClientRect().left, right: n.getBoundingClientRect().right }));
  expect(await scrolled(page)).toBeCloseTo(1, 2);
  expect((await seen()).right).toBeLessThanOrEqual(0);
  await scrollScreens(page, 2);
  await expect.poll(async () => (await seen()).left).toBeGreaterThan(400);

  // Back in Edit: grab it and bring it back onto the page.
  await page.keyboard.press('Tab');
  await scrollScreens(page, 1);
  await expect.poll(() => scrolled(page)).toBeCloseTo(1, 2);
  await page.waitForTimeout(100);
  await drag(page, await grab('ghost-enter'), { x: tl.x + 200, y: tl.y + 120 });
  expect((await overlap('ghost-enter')).onPage).toBe(true);
});

/** The ball's left edge in design px of the page, wherever it is shown. */
const ballX = (page: Page) =>
  page.evaluate(() => {
    const stage = document.querySelectorAll('.mg-section > .mg-frame > .mg-stage')[1]!.getBoundingClientRect();
    return Math.round(((document.querySelector('[data-mg-el]')!.getBoundingClientRect().left - stage.left) / stage.width) * 1440);
  });

for (const [name, phases] of [
  ['only Enter', { enter: true }],
  ['only Leave', { leave: true }],
  ['Enter and Leave', { enter: true, leave: true }],
] as const) {
  test(`${name}: Preview and the exported file play the same, and backwards on scroll up`, async ({ page }, testInfo) => {
    // A wide window: there is background on both sides of the page.
    await page.setViewportSize({ width: 1700, height: 800 });
    await openEditor(page);
    await load(page, ballPage(phases));
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('toggle-edit')).toBeVisible();

    const E = 'enter' in phases;
    const L = 'leave' in phases;
    const margin = Math.round(((1700 / (800 / 900)) - 1440) / 2);
    // Screens into the page → where the ball should be. The section is pinned from 1 to 4.
    const way: [number, number][] = [
      [1, E ? 620 - 860 - margin : 620],
      [1.5, E ? 620 - (860 + margin) / 2 : 620],
      [2, 620],
      [2.5, 620],
      [3, 620],
      [3.5, L ? 620 + (860 + margin) / 2 : 620],
      [4, L ? 620 + 860 + margin : 620],
    ];
    const play = async (go: (n: number) => Promise<unknown>) => {
      for (const [n, x] of [...way, ...[...way].reverse()]) {
        await go(n);
        await expect.poll(async () => Math.abs((await ballX(page)) - x), { message: `at ${n}` }).toBeLessThanOrEqual(1);
      }
    };
    await play((n) => scrollScreens(page, n));
    // Out of the window, not just out of the page.
    if (E) {
      await scrollScreens(page, 1);
      await expect.poll(() => page.locator('[data-mg-el]').evaluate((n) => n.getBoundingClientRect().right)).toBeLessThanOrEqual(0);
    }

    await page.keyboard.press('Tab');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
    const file = testInfo.outputPath('ball.html');
    await download.saveAs(file);
    await page.goto(pathToFileURL(file).href);
    await expect(page.locator('.mg-section')).toHaveCount(3);
    await play((n) => page.evaluate((n) => window.scrollTo(0, window.innerHeight * n), n));
  });
}

test('a selected ghost scales, rotates, and gets its own opacity and color; Esc and Delete', async ({ page }) => {
  await openBall(page);
  const home = await ball(page);
  await page.getByTestId('ghost-tag-leave').click();
  const fields = page.getByTestId('pose-fields');
  await expect(fields).toBeVisible();
  await expect(page.getByTestId('floating-panel').locator('header')).toHaveText('Circle · Leave');

  const frame = page.getByTestId('selection-frame');
  const b = (await frame.boundingBox())!;
  // A corner towards the center: half the size. The ghost's center stays.
  const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await drag(page, { x: b.x, y: b.y }, { x: b.x + b.width / 4, y: b.y + b.height / 4 });
  expect((await ball(page)).leave!.pose).toMatchObject({ scale: 0.5, dx: 860, dy: 0 });
  // Just outside a corner: rotate, a quarter turn with Shift.
  const small = (await frame.boundingBox())!;
  await page.mouse.move(small.x - 8, small.y - 8);
  await page.mouse.down();
  await page.keyboard.down('Shift');
  await page.mouse.move(c.x + (c.x - small.x) + 8, small.y - 8, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  expect((await ball(page)).leave!.pose.rotate).toBe(90);

  await fields.getByTestId('field-pose-opacity').locator('input').fill('30');
  await page.keyboard.press('Enter');
  await fields.getByTestId('field-pose-color').getByRole('button', { name: 'Color #111111' }).click();
  const after = await ball(page);
  expect(after.leave!.pose).toMatchObject({ opacity: 0.3, color: '#111111' });
  expect({ ...after, leave: null }).toEqual({ ...home, leave: null });

  // Esc goes back to the element, which is still selected.
  await page.keyboard.press('Escape');
  await expect(fields).toBeHidden();
  await expect(page.getByTestId('scroll-fields')).toBeVisible();
  // Delete with the ghost selected removes only Leave.
  await page.getByTestId('ghost-leave').click();
  await page.keyboard.press('Backspace');
  await expect(page.getByTestId('ghost-leave')).toHaveCount(0);
  expect(await ball(page)).toEqual({ ...home, leave: null });
});

test('where a ghost overlaps the element a drag moves the element; the ghost’s name still reaches the ghost', async ({ page }) => {
  await openEditor(page);
  const p = ballPage({ enter: true });
  p.sections[1]!.elements[0]!.enter!.pose.dx = 20;
  await load(page, p);
  await scrollScreens(page, 1);
  await page.mouse.click(...(Object.values(await stagePoint(page, 1, 720, 450)) as [number, number]));
  await dragStage(page, [740, 450], [740, 550]);
  expect(Math.abs((await ball(page)).y - 450)).toBeLessThanOrEqual(3);
  await page.getByTestId('ghost-tag-enter').click();
  await expect(page.getByTestId('pose-fields')).toBeVisible();
  // Now the ghost is the one that moves, also over the element…
  const before = await places(page);
  await dragStage(page, [740, 500], [740, 400]);
  expect((await places(page)).home).toEqual(before.home);
  expect((await places(page)).enter!.y).toBeLessThan(before.enter!.y - 90);
  // …and a plain click there goes back to the element.
  await page.mouse.click(...(Object.values(await stagePoint(page, 1, 740, 460)) as [number, number]));
  await expect(page.getByTestId('scroll-fields')).toBeVisible();
});

test('the panel keeps clear of the selection’s ghosts when there is room', async ({ page }) => {
  await openEditor(page);
  const p = ballPage({ enter: true });
  Object.assign(p.sections[1]!.elements[0]!.enter!.pose, { dx: 0, dy: 330, scale: 1.5 });
  await load(page, p);
  await scrollScreens(page, 1);
  await page.mouse.click(...(Object.values(await stagePoint(page, 1, 720, 450)) as [number, number]));
  const [panel, ghost] = [page.getByTestId('floating-panel'), page.getByTestId('ghost-enter')];
  await expect.poll(async () => {
    const [a, b] = [(await panel.boundingBox())!, (await ghost.boundingBox())!];
    return a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height;
  }).toBe(true);
});

test('a section that isn’t pinned: the panel says so and pins it in one click', async ({ page }) => {
  await openEditor(page);
  const p = createProject('Loose');
  p.sections.push(createSection('Two'));
  p.sections[1]!.elements.push(createRect({ x: 600, y: 300, width: 240, height: 240 }));
  await load(page, p);
  await scrollScreens(page, 1);
  await page.mouse.click(...(Object.values(await stagePoint(page, 1, 720, 420)) as [number, number]));
  await expect(page.getByTestId('pin-note')).toHaveCount(0);
  await page.getByTestId('field-enter').check();
  await page.getByTestId('field-leave').check();
  await expect(page.getByTestId('pin-note')).toContainText('Not pinned');

  // The new poses are outside the page: Enter left, Leave right, clear of the element.
  const el = await ball(page);
  expect(el.x + el.enter!.pose.dx + el.width).toBeLessThan(0);
  expect(el.x + el.leave!.pose.dx).toBeGreaterThan(1440);

  const steps = await undoSteps(page);
  await page.getByTestId('pin-section').click();
  await expect(page.getByTestId('pin-note')).toHaveCount(0);
  expect((await state(page)).project.sections[1]!.pin).toBe(2);
  expect(await ball(page)).toMatchObject({ enter: { from: 0, to: 0.7 }, leave: { from: 1.3, to: 2 } });
  expect(await undoSteps(page)).toBe(steps + 1);
});

test('the ruler shows entering, staying and leaving; the edges drag, and Leave never starts before Enter ends', async ({ page }) => {
  await openBall(page);
  const ruler = page.getByTestId('scroll-ruler');
  const track = (await ruler.locator('.ruler__track').boundingBox())!;
  const screen = track.height / 6; // 1 + (1 + 3) + 1 screens
  const bar = (phase: string) => ruler.locator(`[data-testid=ruler-bar][data-phase=${phase}]`);
  const span = async (l: ReturnType<typeof bar>) => {
    const b = (await l.boundingBox())!;
    return [(b.y - track.y) / screen, (b.y + b.height - track.y) / screen].map((v) => Math.round(v * 10) / 10);
  };
  expect([await span(bar('enter')), await span(ruler.getByTestId('ruler-stay')), await span(bar('leave'))]).toEqual([[1, 2], [2, 3], [3, 4]]);

  const dragBy = async (l: ReturnType<typeof bar>, screens: number) => {
    const b = (await l.boundingBox())!;
    const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    await drag(page, from, { x: from.x, y: from.y + screens * screen });
  };
  const times = async () => {
    const el = await ball(page);
    return [el.enter!.from, el.enter!.to, el.leave!.from, el.leave!.to];
  };
  const steps = await undoSteps(page);
  await dragBy(bar('enter').locator('[data-edge=to]'), -0.5);
  expect(await times()).toEqual([0, 0.5, 2, 3]);
  await dragBy(bar('leave').locator('[data-edge=from]'), -1.9);
  expect(await times()).toEqual([0, 0.5, 0.5, 3]);
  await dragBy(bar('enter').locator('[data-edge=from]'), 0.2);
  expect(await times()).toEqual([0.2, 0.5, 0.5, 3]);
  expect(await undoSteps(page)).toBe(steps + 3);
  await page.getByTestId('undo').click();
  await page.getByTestId('undo').click();
  // The stretch in between moves both.
  await dragBy(ruler.getByTestId('ruler-stay'), 0.4);
  expect(await times()).toEqual([0.4, 0.9, 2.4, 3.4]);
});

test('a page saved by the previous version opens with its Move as Enter, playing as before', async ({ page }) => {
  await openEditor(page);
  await page.getByTestId('project-name').click();
  await page.getByTestId('project-name-input').fill('Old page');
  await page.keyboard.press('Enter');
  await expect(page.locator('.topbar__save')).toHaveText('Saved');
  await page.waitForTimeout(600);
  // Rewrite what is stored as version 3: a ball that comes in from 60 px outside the page.
  const sections = ballPage({}).sections.map((s) => ({
    ...s,
    elements: s.elements.map(({ enter: _e, leave: _l, ...e }) => ({
      ...e,
      move: { start: { dx: -880, dy: 0, scale: 1, rotate: 0, opacity: 1, color: null }, from: 0, to: 2 },
    })),
  }));
  await page.evaluate(
    (sections) =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('mg-scroll');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('projects', 'readwrite');
          const store = tx.objectStore('projects');
          const all = store.getAll();
          all.onsuccess = () => {
            for (const r of all.result) store.put({ ...r, data: { ...r.data, version: 3, sections } });
          };
          tx.oncomplete = () => {
            open.result.close();
            done();
          };
          tx.onerror = () => fail(tx.error);
        };
      }),
    sections,
  );
  await page.setViewportSize({ width: 1700, height: 800 });
  await page.reload();
  await expect(page.getByTestId('project-name')).toHaveText('Old page');
  await expect(page.locator('.mg-section')).toHaveCount(3);
  expect(await ball(page)).toMatchObject({ enter: { from: 0, to: 2, pose: { dx: -880 } }, leave: null });
  await page.keyboard.press('Tab');
  // Exactly the old places, also in a window wider than the page.
  for (const [n, x] of [[1, -260], [2, 180], [3, 620], [4, 620], [2, 180], [1, -260]] as const) {
    await scrollScreens(page, n);
    await expect.poll(async () => Math.abs((await ballX(page)) - x), { message: `at ${n}` }).toBeLessThanOrEqual(1);
  }
});
