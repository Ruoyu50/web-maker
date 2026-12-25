import { expect, test, type Page } from '@playwright/test';
import { createEllipse, createProject, createRect, createSection } from '@mg/schema';
import { ball, ballPage, drag, dragStage, load, openBall, openEditor, places, scrolled, scrollScreens, stagePoint, state, undoSteps } from './helpers';

/** What is selected, e.g. ['Ball', 'Ball enter']. */
const selection = (page: Page) =>
  page.evaluate(() => {
    const mg = (window as any).__mg;
    const { selectedIds, ghosts } = mg.useUi.getState();
    const name = (id: string) => mg.useDocument.getState().project.sections.flatMap((s: any) => s.elements).find((e: any) => e.id === id)?.name;
    return [...selectedIds.map(name), ...ghosts.map((g: any) => `${name(g.id)} ${g.phase}`)].sort() as string[];
  });
const click = async (page: Page, x: number, y: number) => {
  const p = await stagePoint(page, 1, x, y);
  await page.mouse.click(p.x, p.y);
};
const shiftClick = async (page: Page, x: number, y: number) => {
  await page.keyboard.down('Shift');
  await click(page, x, y);
  await page.keyboard.up('Shift');
};
type At = { x: number; y: number };
/** How far each place moved, to the nearest 5 design px (a mouse px is more than one of them). */
const moved = (a: Awaited<ReturnType<typeof places>>, b: Awaited<ReturnType<typeof places>>) => {
  const d = (p: At | null, q: At | null) => [q!.x - p!.x, q!.y - p!.y].map((v) => Math.round(v / 5) * 5 || 0);
  return { home: d(a.home, b.home), enter: d(a.enter, b.enter), leave: d(a.leave, b.leave) };
};
const STILL = [0, 0];

test('dragging a path moves both its ends and nothing else, in one undo step', async ({ page }) => {
  await openBall(page);
  const start = await places(page);
  const steps = await undoSteps(page);
  // The wide part around the line, not the line itself.
  await dragStage(page, [250, 456], [350, 556]);
  let now = await places(page);
  expect(moved(start, now)).toEqual({ home: [100, 100], enter: [100, 100], leave: STILL });
  expect(await selection(page)).toEqual(['Ball', 'Ball enter']);
  expect(await undoSteps(page)).toBe(steps + 1);
  await page.getByTestId('undo').click();
  expect(await places(page)).toEqual(start);

  await dragStage(page, [1150, 450], [1100, 350]);
  now = await places(page);
  expect(moved(start, now)).toEqual({ home: [-50, -100], enter: STILL, leave: [-50, -100] });
  expect(await selection(page)).toEqual(['Ball', 'Ball leave']);
  await expect(page.getByTestId('motion-path')).toHaveCount(2);
});

test('hovering a path shows a move cursor and highlights the line and both ends', async ({ page }) => {
  await openBall(page);
  const path = page.getByTestId('path-enter');
  const cursor = () => path.evaluate((n) => getComputedStyle(n).cursor);
  const p = await stagePoint(page, 1, 250, 455);
  await page.mouse.move(p.x, p.y);
  await expect.poll(cursor).toBe('move');
  await expect(page.locator('.overlay__path-group--hot')).toHaveAttribute('data-phase', 'enter');
  await expect(page.getByTestId('ghost-enter')).toHaveClass(/overlay__ghost--hot/);
  await expect(page.locator('.overlay__path-end')).toBeVisible();
  await expect(page.getByTestId('ghost-leave')).not.toHaveClass(/overlay__ghost--hot/);
  // Over the element the line gives way.
  const c = await stagePoint(page, 1, 680, 450);
  await page.mouse.move(c.x, c.y);
  await expect(page.locator('.overlay__path-group--hot')).toHaveCount(0);
});

test('the panel leaves the paths free to grab when there is room', async ({ page }) => {
  await openBall(page);
  const panel = (await page.getByTestId('floating-panel').boundingBox())!;
  const [a, b] = [await stagePoint(page, 1, 0, 450), await stagePoint(page, 1, 1440, 450)];
  expect(panel.y > a.y || panel.y + panel.height < a.y || panel.x > b.x || panel.x + panel.width < a.x).toBe(true);
});

test('where a path crosses an element or a ghost, that one is pressed', async ({ page }) => {
  await openEditor(page);
  const p = ballPage({ enter: true, leave: true });
  p.sections[1]!.elements.push(createRect({ name: 'Card', x: 200, y: 400, width: 100, height: 100 }));
  await load(page, p);
  await scrollScreens(page, 1);
  await click(page, 720, 420);
  const before = await places(page);
  await dragStage(page, [250, 450], [250, 650]);
  expect(await selection(page)).toEqual(['Card']);
  expect(await places(page)).toEqual(before);
  // Near the center of the ball the line runs over the ball: only the ball moves.
  await click(page, 720, 450);
  await dragStage(page, [660, 450], [660, 550]);
  expect(moved(before, await places(page))).toEqual({ home: [0, 100], enter: STILL, leave: STILL });
});

test('selected places move together, also across elements; grabbing another selects and moves only that', async ({ page }) => {
  await openEditor(page);
  const p = ballPage({ enter: true, leave: true });
  const other = createEllipse({ name: 'Other', x: 300, y: 100, width: 100, height: 100 });
  p.sections[1]!.elements.push(other);
  await load(page, p);
  await scrollScreens(page, 1);
  await click(page, 720, 450);
  await shiftClick(page, -140, 450);
  await shiftClick(page, 350, 150);
  expect(await selection(page)).toEqual(['Ball', 'Ball enter', 'Other']);

  const start = await places(page);
  const steps = await undoSteps(page);
  // By the ghost: all three move, Leave stays.
  await dragStage(page, [-140, 450], [-90, 550]);
  expect(moved(start, await places(page))).toEqual({ home: [50, 100], enter: [50, 100], leave: STILL });
  const o = (await state(page)).project.sections[1]!.elements[1]!;
  expect(Math.abs(o.x - 350)).toBeLessThanOrEqual(3);
  expect(Math.abs(o.y - 200)).toBeLessThanOrEqual(3);
  expect(await undoSteps(page)).toBe(steps + 1);
  expect(await selection(page)).toEqual(['Ball', 'Ball enter', 'Other']);

  // Leave isn't selected: it moves alone.
  const before = await places(page);
  await dragStage(page, [1580, 450], [1500, 300]);
  expect(moved(before, await places(page))).toEqual({ home: STILL, enter: STILL, leave: [-80, -150] });
  expect(await selection(page)).toEqual(['Ball leave']);

  // A click (no drag) on one of several selected leaves just that one.
  await shiftClick(page, 770, 550);
  expect(await selection(page)).toEqual(['Ball', 'Ball leave']);
  await click(page, 770, 550);
  expect(await selection(page)).toEqual(['Ball']);
});

test('Shift-click adds and removes on release, for elements, ghosts and paths', async ({ page }) => {
  await openBall(page);
  const at = async (x: number, y: number) => {
    const p = await stagePoint(page, 1, x, y);
    await page.mouse.move(p.x, p.y);
  };
  await page.keyboard.down('Shift');
  await at(-140, 450);
  await page.mouse.down();
  expect(await selection(page)).toEqual(['Ball']);
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Ball', 'Ball enter']);
  await at(720, 450);
  await page.mouse.down();
  expect(await selection(page)).toEqual(['Ball', 'Ball enter']);
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Ball enter']);
  // A path stands for both its ends.
  await at(1150, 450);
  await page.mouse.down();
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Ball', 'Ball enter', 'Ball leave']);
  await page.mouse.down();
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Ball enter']);
  await page.keyboard.up('Shift');
});

for (const [what, from, both] of [
  ['an element', [720, 450], false],
  ['a ghost', [-140, 450], false],
  ['a path', [250, 450], true],
] as const) {
  test(`Shift-dragging ${what} keeps to one axis, whether pressed before or during the drag`, async ({ page }) => {
    await openBall(page);
    const start = await places(page);
    const part = what === 'a ghost' ? 'enter' : 'home';
    const by = async () => moved(start, await places(page))[part];
    const [a, b] = [await stagePoint(page, 1, from[0], from[1]), await stagePoint(page, 1, from[0] + 60, from[1] + 160)];
    await page.keyboard.down('ControlOrMeta'); // no snapping

    // Before.
    await page.keyboard.down('Shift');
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 6 });
    expect(await by()).toEqual([0, 160]);
    // Let go of it, and press it again, without moving the pointer.
    await page.keyboard.up('Shift');
    await expect.poll(by).toEqual([60, 160]);
    await page.keyboard.down('Shift');
    await expect.poll(by).toEqual([0, 160]);
    await page.mouse.up();
    await page.keyboard.up('Shift');
    expect(await by()).toEqual([0, 160]);
    // Nothing got deselected: what wasn't selected was added.
    expect(await selection(page)).toEqual(what === 'an element' ? ['Ball'] : ['Ball', 'Ball enter']);
    if (both) expect(moved(start, await places(page)).enter).toEqual([0, 160]);
    await page.keyboard.up('ControlOrMeta');
    await page.getByTestId('undo').click();
    expect(await places(page)).toEqual(start);
  });
}

test('Shift-dragging something unselected adds it, and everything selected moves', async ({ page }) => {
  await openBall(page);
  const start = await places(page);
  await page.keyboard.down('Shift');
  await dragStage(page, [1580, 450], [1500, 440]);
  await page.keyboard.up('Shift');
  expect(await selection(page)).toEqual(['Ball', 'Ball leave']);
  expect(moved(start, await places(page))).toEqual({ home: [-80, 0], enter: STILL, leave: [-80, 0] });
});

test('a marquee takes elements and ghosts; ghosts stay on show, and only a click on empty space deselects', async ({ page }) => {
  await openBall(page);
  const down = async (x: number, y: number) => {
    const p = await stagePoint(page, 1, x, y);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
  };
  const to = async (x: number, y: number) => {
    const p = await stagePoint(page, 1, x, y);
    await page.mouse.move(p.x, p.y, { steps: 5 });
  };
  // From the empty space left of the page over Enter and the ball.
  await down(-270, 250);
  await expect(page.getByTestId('ghost-enter')).toBeVisible();
  await to(-200, 300);
  await expect(page.getByTestId('ghost-enter')).toBeVisible();
  await expect(page.getByTestId('ghost-leave')).toBeVisible();
  await to(700, 500);
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Ball', 'Ball enter']);

  // Only a ghost; then around nothing: the selection stays.
  await down(1450, 250);
  await to(1600, 500);
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Ball leave']);
  await expect(page.getByTestId('ghost-enter')).toBeVisible();
  await down(100, 100);
  await to(300, 200);
  await page.mouse.up();
  expect(await selection(page)).toEqual(['Ball leave']);

  // With Shift it adds.
  await page.keyboard.down('Shift');
  await down(-270, 250);
  await to(-100, 500);
  await page.mouse.up();
  await click(page, 100, 100);
  await page.keyboard.up('Shift');
  expect(await selection(page)).toEqual(['Ball enter', 'Ball leave']);
  // Two ghosts: their looks change together, and they move together.
  await page.getByTestId('field-pose-opacity').locator('input').fill('40');
  await page.keyboard.press('Enter');
  expect(await ball(page)).toMatchObject({ enter: { pose: { opacity: 0.4 } }, leave: { pose: { opacity: 0.4 } } });

  await click(page, 720, 850);
  expect(await selection(page)).toEqual([]);
  await expect(page.getByTestId('ghost-enter')).toHaveCount(0);
});

test('an element dragged to another section together with its Enter takes everything along', async ({ page }) => {
  await openEditor(page);
  const p = ballPage({ enter: true, leave: true });
  p.sections[1]!.pin = 0;
  await load(page, p);
  await scrollScreens(page, 0.6);
  await click(page, 720, 450);
  await shiftClick(page, -140, 450);
  const before = await ball(page);
  await dragStage(page, [720, 450], [720, -150]);
  const s = await state(page);
  const el = s.project.sections[0]!.elements[0]!;
  expect(Math.abs(el.y - 650)).toBeLessThanOrEqual(3);
  expect([el.enter!.pose, el.leave!.pose]).toEqual([before.enter!.pose, before.leave!.pose]);
  expect(await selection(page)).toEqual(['Ball', 'Ball enter']);
  await page.getByTestId('undo').click();
  expect(await ball(page)).toEqual(before);
});

test.describe('the pushpin on the ruler', () => {
  test('switches the pin and back without selecting or scrolling, one undo step each', async ({ page }) => {
    await openEditor(page);
    const p = ballPage({ enter: true, leave: true });
    Object.assign(p.sections[1]!, { pin: 0, height: 2 });
    p.sections[2]!.elements.push(createRect({ name: 'Mark', x: 100, y: 100, width: 100, height: 100 }));
    await load(page, p);
    const pins = page.getByTestId('ruler-pushpin');
    const pin = pins.nth(1);
    await expect(pins).toHaveCount(3);
    await expect(pin).toHaveAttribute('aria-pressed', 'false');
    await expect(pin).toHaveAccessibleName('Pin Pinned');
    await expect(pin).toHaveAttribute('title', /Not pinned/);
    const section = async () => (await state(page)).project.sections[1]!;
    const loose = await section();
    const steps = await undoSteps(page);

    await pin.click();
    await expect(pin).toHaveAttribute('aria-pressed', 'true');
    await expect(pin).toHaveAttribute('title', /Pinned: stays on screen for 2 screens/);
    expect(await section()).toMatchObject({ pin: 2, height: 1 });
    expect(await undoSteps(page)).toBe(steps + 1);
    const s = await state(page);
    expect([await selection(page), s.sectionId, await scrolled(page)]).toEqual([[], p.sections[0]!.id, 0]);
    await expect(page.getByTestId('floating-panel')).toHaveCount(0);

    // Its own length and times come back after a round trip, also over a reload.
    await page.evaluate(() => {
      (window as any).__mg.useDocument.getState().commit((d: any) => {
        d.sections[1].pin = 3;
        Object.assign(d.sections[1].elements[0].enter, { from: 0.3, to: 1.2 });
        Object.assign(d.sections[1].elements[0].leave, { from: 1.6, to: 2.9 });
      });
    });
    const pinned = await section();
    await pin.click();
    expect({ ...(await section()), pinMemory: 0 }).toEqual({ ...loose, pinMemory: 0 });
    await page.waitForTimeout(600);
    await expect(page.locator('.topbar__save')).toHaveText('Saved');
    await page.reload();
    await expect(page.locator('.mg-section')).toHaveCount(3);
    await pin.click();
    expect({ ...(await section()), pinMemory: 0 }).toEqual({ ...pinned, pinMemory: 0 });

    // Further down, what is in the window stays there although the page above changes length.
    await scrollScreens(page, 5);
    const mark = () => page.locator('[data-mg-el]').last().evaluate((n) => Math.round(n.getBoundingClientRect().top));
    await page.evaluate(() => (window as any).__mg.useDocument.getState().commit((d: any) => { d.sections.push({ ...d.sections[0], id: 'tail', height: 4 }); }));
    const top = await mark();
    await pin.click();
    expect(Math.abs((await mark()) - top)).toBeLessThanOrEqual(1);
    await pin.click();
    expect(Math.abs((await mark()) - top)).toBeLessThanOrEqual(1);
  });

  test('stays visible beside a long name and in tiny sections, clear of everything else; the name still drags', async ({ page }) => {
    await openEditor(page);
    const p = createProject('Many');
    p.sections = Array.from({ length: 40 }, (_, i) => {
      const s = createSection(i === 0 ? 'A very long section name indeed' : `Section ${i}`, { pin: i % 2 ? 0.5 : 0, height: i % 2 ? 1 : 0.5 });
      if (i % 2) s.elements.push(createEllipse({ enter: { pose: { dx: -900, dy: 0, scale: 1, rotate: 0, opacity: 1, color: null }, from: 0, to: 0.5, clearWindow: true } } as any));
      return s;
    });
    await load(page, p);
    const problems = await page.evaluate(() => {
      const box = (n: globalThis.Element) => n.getBoundingClientRect();
      const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      const all = (id: string) => [...document.querySelectorAll(`[data-testid=${id}]`)];
      const bad: string[] = [];
      all('ruler-pushpin').forEach((n, i) => {
        const [r, sec] = [box(n), box(all('ruler-section')[i]!)];
        if (r.width < 4 || r.top < sec.top || r.bottom > sec.bottom + 0.5) bad.push(`pin ${i} is cut off`);
        const others = [...all('ruler-section-label'), ...all('ruler-bar'), ...all('ruler-pushpin').filter((o) => o !== n), ...document.querySelectorAll('.ruler__pin span')];
        if (others.some((o) => hit(r, box(o)))) bad.push(`pin ${i} overlaps`);
      });
      return bad;
    });
    expect(problems).toEqual([]);

    p.sections = p.sections.slice(0, 3);
    await load(page, p);
    const labels = page.getByTestId('ruler-section-label');
    expect(await labels.first().evaluate((n) => n.scrollWidth > n.clientWidth && getComputedStyle(n).textOverflow)).toBe('ellipsis');
    await expect(page.getByTestId('ruler-pushpin').first()).toBeVisible();
    const a = (await labels.first().boundingBox())!;
    const track = (await page.locator('.ruler__track').boundingBox())!;
    await drag(page, { x: a.x + 8, y: a.y + 6 }, { x: a.x + 8, y: track.y + track.height * 0.95 });
    await expect(labels.last()).toHaveText('A very long section name indeed');
    await labels.last().click();
    expect((await state(page)).sectionId).toBe(p.sections[0]!.id);
  });

  test('in Preview it only shows the state', async ({ page }) => {
    await openEditor(page);
    await load(page, ballPage({ enter: true }));
    await page.keyboard.press('Tab');
    await page.keyboard.press('g');
    const pin = page.getByTestId('ruler-pushpin').nth(1);
    await expect(pin).toHaveRole('img');
    await expect(pin).toHaveAccessibleName(/Pinned: Pinned: stays on screen for 3 screens/);
    await expect(pin).toHaveAttribute('title', /Pinned/);
    const before = (await state(page)).project;
    await pin.click();
    expect((await state(page)).project).toEqual(before);
    expect(await scrolled(page)).toBe(0);
  });
});

test('reduced motion: an element that leaves fades out where it is while it would leave', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openEditor(page);
  await load(page, ballPage({ enter: true, leave: true }));
  await page.keyboard.press('Tab');
  const look = () =>
    page.locator('[data-mg-el]').evaluate((n) => {
      const stage = n.closest('.mg-stage')!.getBoundingClientRect();
      return [Math.round(((n.getBoundingClientRect().left - stage.left) / stage.width) * 1440), Math.round(Number(getComputedStyle(n).opacity) * 10) / 10];
    });
  for (const [at, opacity] of [[1.5, 1], [3, 1], [3.5, 0.5], [4, 0], [3.5, 0.5], [2, 1]] as const) {
    await scrollScreens(page, at);
    await expect.poll(look, { message: `at ${at}` }).toEqual([620, opacity]);
  }
});
