import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { createEllipse, createProject, createSection, type Project } from '@mg/schema';
import { createSampleProject } from '../apps/editor/src/sample/threeOrangeBalls';
import { drag, load, openEditor, scroller, stagePoint, state } from './helpers';

const SAMPLE_FILE = resolve(__dirname, '../samples/three-orange-balls.html');
const BALLS = ['el_ball_1', 'el_ball_2', 'el_ball_3'];
/** Centers of the three balls in the Gather stage, design px: where they start, where they end. */
const STARTS = [[180, 230], [720, 710], [1260, 220]];
const ENDS = [[510, 380], [720, 380], [930, 380]];

type Where = 'editor' | 'window';

/** The Gather stage's top (CSS px from the top of the viewport) and the balls' centers (design px). */
async function gather(page: Page, where: Where) {
  return page.evaluate(
    ({ ids, where }) => {
      const view = where === 'editor' ? document.querySelector('[data-testid=page-scroller]')!.getBoundingClientRect().top : 0;
      const stage = document.querySelectorAll('.mg-stage')[1]!.getBoundingClientRect();
      const s = stage.width / 1440;
      return {
        stageTop: Math.round(stage.top - view),
        balls: ids.map((id) => {
          const r = document.querySelector(`[data-mg-el="${id}"]`)!.getBoundingClientRect();
          return [Math.round((r.left + r.width / 2 - stage.left) / s), Math.round((r.top + r.height / 2 - stage.top) / s)];
        }),
      };
    },
    { ids: BALLS, where },
  );
}

async function scrollScreens(page: Page, where: Where, n: number) {
  if (where === 'editor') await scroller(page).evaluate((el, n) => (el.scrollTop = el.clientHeight * n), n);
  else await page.evaluate((n) => window.scrollTo(0, window.innerHeight * n), n);
}

/** Scroll, then wait for the scrubbed moves to settle (they trail the scroll a little). */
async function settle(page: Page, where: Where, n: number) {
  await scrollScreens(page, where, n);
  let last = '';
  await expect
    .poll(async () => {
      const now = JSON.stringify(await gather(page, where));
      const same = now === last;
      last = now;
      return same;
    }, { intervals: [250], timeout: 5000 })
    .toBe(true);
  return gather(page, where);
}

const opacity = (page: Page, id: string) =>
  page.evaluate((id) => Number(getComputedStyle(document.querySelector(`[data-mg-el="${id}"]`)!).opacity), id);

/** The sample's pin, moves and caption swap, wherever it is shown. */
async function checkSample(page: Page, where: Where) {
  // Gather starts at screen 1 and stays pinned for 2: the balls start apart…
  expect(await settle(page, where, 1)).toEqual({ stageTop: 0, balls: STARTS });
  const middle = await settle(page, where, 2);
  expect(middle.stageTop).toBe(0);
  // …are on their way halfway…
  middle.balls.forEach((b, i) => expect(b).not.toEqual(STARTS[i]));
  // …and have gathered by the end, still pinned.
  expect(await settle(page, where, 2.95)).toEqual({ stageTop: 0, balls: ENDS });
  // The caption swap: "alone" faded out past 1 screen in, "together" faded in.
  await expect.poll(() => opacity(page, 'el_caption_alone')).toBe(0);
  expect(await opacity(page, 'el_caption_together')).toBe(1);
  // Back up: the same poses in reverse, and the first caption comes back.
  expect(await settle(page, where, 1)).toEqual({ stageTop: 0, balls: STARTS });
  await expect.poll(() => opacity(page, 'el_caption_alone')).toBe(1);
  expect(await opacity(page, 'el_caption_together')).toBe(0);
  return middle;
}

test.describe('editor', () => {
  test.beforeEach(async ({ page }) => {
    await openEditor(page);
  });

  test('drag a section name on the ruler to reorder sections; click it to go there', async ({ page }) => {
    const p = createProject('Order');
    p.sections = ['A', 'B', 'C'].map((n) => createSection(n));
    await load(page, p);
    const ruler = page.getByTestId('scroll-ruler');
    const labels = ruler.getByTestId('ruler-section-label');
    await expect(labels).toHaveText(['A', 'B', 'C']);

    // Drag "A" below the middle of "C".
    const track = (await ruler.locator('.ruler__track').boundingBox())!;
    const a = (await labels.nth(0).boundingBox())!;
    await page.mouse.move(a.x + 8, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + 8, track.y + track.height * 0.7, { steps: 6 });
    await expect(ruler.getByTestId('ruler-insert')).toBeVisible();
    await page.mouse.move(a.x + 8, track.y + track.height * 0.9, { steps: 4 });
    await page.mouse.up();
    await expect(labels).toHaveText(['B', 'C', 'A']);
    const sections = () => page.locator('[data-testid=page-scroller] .mg-section').evaluateAll((n) => n.map((x) => x.getAttribute('data-mg-section')));
    expect(await sections()).toEqual([p.sections[1]!.id, p.sections[2]!.id, p.sections[0]!.id]);

    // One undo step.
    await page.keyboard.press('ControlOrMeta+z');
    await expect(labels).toHaveText(['A', 'B', 'C']);
    expect(await sections()).toEqual(p.sections.map((s) => s.id));

    // A plain click selects the section and scrolls to it.
    await labels.nth(2).click();
    const s = await state(page);
    expect(s.sectionId).toBe(p.sections[2]!.id);
    await expect(page.getByTestId('section-outline')).toBeVisible();
    expect(await scroller(page).evaluate((el) => el.scrollTop / el.clientHeight)).toBeCloseTo(2, 1);
  });

  test('G in Preview shows and hides section guides and the ruler, without moving the page', async ({ page }) => {
    const p = createSampleProject();
    await load(page, p);
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('preview-hint')).toHaveText('G: guides');
    await expect(page.getByTestId('preview-guides')).toHaveCount(0);
    await expect(page.getByTestId('scroll-ruler')).toHaveCount(0);
    const width = await scroller(page).evaluate((el) => el.clientWidth);

    await page.keyboard.press('g');
    await expect(page.getByTestId('preview-guide')).toHaveCount(4);
    await expect(page.getByTestId('preview-guide').nth(1)).toContainText('Gather · starts at 1 · pinned for 2');
    await expect(page.locator('.preview-guides__line--pin')).toHaveCount(1);
    const ruler = page.getByTestId('scroll-ruler');
    await expect(ruler).toBeVisible();
    await expect(ruler.getByTestId('ruler-bar')).toHaveCount(4);
    // Read-only: no handles, no dragging names.
    await expect(ruler.locator('[data-edge]')).toHaveCount(0);
    await expect(ruler.locator('.ruler__name--draggable')).toHaveCount(0);
    expect(await scroller(page).evaluate((el) => el.clientWidth)).toBe(width);

    // Still a navigator: click at 2/6 of the track → the window's top at screen 2.
    const track = (await ruler.locator('.ruler__track').boundingBox())!;
    await page.mouse.click(track.x + 20, track.y + (track.height * 2) / 6);
    expect(await scroller(page).evaluate((el) => el.scrollTop / el.clientHeight)).toBeCloseTo(2, 1);
    expect((await state(page)).mode).toBe('preview');

    await page.keyboard.press('g');
    await expect(page.getByTestId('preview-guides')).toHaveCount(0);
    await expect(page.getByTestId('scroll-ruler')).toHaveCount(0);
  });

  test('the ruler marks each Appear with a dot and each fade-out with a ring', async ({ page }) => {
    const p = createSampleProject();
    await load(page, p);
    const ruler = page.getByTestId('scroll-ruler');
    const appearing = p.sections.flatMap((s) => s.elements).filter((e) => e.appear.type !== 'none');
    await expect(ruler.getByTestId('ruler-appear')).toHaveCount(appearing.length);
    await expect(ruler.getByTestId('ruler-fade-out')).toHaveCount(1);
    // The fade-out ring sits 1 screen into Gather (page screen 2): 2/6 down the track.
    const track = (await ruler.locator('.ruler__track').boundingBox())!;
    const ring = (await ruler.getByTestId('ruler-fade-out').boundingBox())!;
    expect(ring.y + ring.height / 2 - track.y).toBeCloseTo((track.height * 2) / 6, -1);
  });

  test('motion path: a selected moving element shows its start pose as a ghost with an arrow; clicking it edits the start pose', async ({ page }) => {
    const p = createProject('Path');
    const ball = createEllipse({ name: 'Ball', x: 620, y: 350, width: 200, height: 200 });
    ball.move = { start: { dx: -400, dy: 0, scale: 1, rotate: 0, opacity: 0, color: null }, from: -0.5, to: 0 };
    p.sections[0]!.elements.push(ball);
    await load(page, p);
    await expect(page.locator('[data-mg-ghost]')).toHaveCount(0);

    await page.locator(`[data-mg-el="${ball.id}"]`).click();
    // The engine draws the start pose behind the page, translucent even though it starts invisible.
    const ghost = page.locator(`[data-mg-ghost="${ball.id}"]`);
    await expect(ghost).toHaveCount(1);
    expect(await ghost.evaluate((n) => getComputedStyle(n).opacity)).toBe('0.35');
    const ghostBox = (await ghost.boundingBox())!;
    const startAt = await stagePoint(page, 0, 320, 450);
    expect(ghostBox.x + ghostBox.width / 2).toBeCloseTo(startAt.x, -1);
    // The dashed path runs from the start's center to the end's, arrowhead at the end.
    const line = page.getByTestId('motion-path').locator('line');
    await expect(line).toHaveAttribute('marker-end', 'url(#mg-path-arrow)');
    const endAt = await stagePoint(page, 0, 720, 450);
    const canvas = (await page.getByTestId('canvas').boundingBox())!;
    expect(Number(await line.getAttribute('x1')) + canvas.x).toBeCloseTo(startAt.x, -1);
    expect(Number(await line.getAttribute('x2')) + canvas.x).toBeCloseTo(endAt.x, -1);

    // Click the ghost: "Set start pose" for that element.
    await page.getByTestId('motion-ghost').click();
    expect((await page.evaluate(() => (window as any).__mg.useUi.getState().poseEdit))).toBe(true);
    await expect(page.getByTestId('start-pose-fields')).toBeVisible();
    await expect(page.getByTestId('pose-ghost')).toBeVisible();
    await expect(page.locator('[data-mg-ghost]')).toHaveCount(0);
    // Dragging now edits the start pose.
    await drag(page, startAt, await stagePoint(page, 0, 320, 250));
    expect((await state(page)).project.sections[0]!.elements[0]!.move!.start).toMatchObject({ dx: -400, dy: -200 });
    expect((await state(page)).project.sections[0]!.elements[0]!).toMatchObject({ x: 620, y: 350 });
  });

  test('export: one HTML file that scrolls like Preview, works offline and respects reduced motion', async ({ page, context }, testInfo) => {
    await page.getByTestId('open-sample').click();
    await expect(page.getByTestId('ruler-section')).toHaveText(['Hero', 'Gather', 'Bubbles', 'Outro']);

    // Preview first, for reference.
    await page.keyboard.press('Tab');
    const preview = await checkSample(page, 'editor');
    await page.keyboard.press('Tab');

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
    expect(download.suggestedFilename()).toBe('three-orange-balls.html');
    const file = testInfo.outputPath('three-orange-balls.html');
    await download.saveAs(file);
    const kb = Math.round(statSync(file).size / 1024);
    await expect(page.getByTestId('notice')).toHaveText(`Exported three-orange-balls.html · ${kb} KB`);
    testInfo.annotations.push({ type: 'export size', description: `${kb} KB` });

    // Offline: nothing but the file itself may load.
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await context.setOffline(true);
    await page.goto(pathToFileURL(file).href);
    await expect(page.locator('.mg-section')).toHaveCount(4);
    const exported = await checkSample(page, 'window');
    expect(requests.filter((u) => !u.startsWith('file:') && !u.startsWith('data:'))).toEqual([]);
    // Same pose as Preview halfway through the pin (within a pixel or two of easing lag).
    exported.balls.forEach((b, i) => {
      expect(Math.abs(b[0]! - preview.balls[i]![0]!)).toBeLessThanOrEqual(2);
      expect(Math.abs(b[1]! - preview.balls[i]![1]!)).toBeLessThanOrEqual(2);
    });

    // Reduced motion: nothing moves, the balls are where they end; captions still swap (a fade).
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    expect(await settle(page, 'window', 1)).toEqual({ stageTop: 0, balls: ENDS });
    await context.setOffline(false);
  });
});

test('samples/three-orange-balls.html is up to date, opens from disk, pins and moves the balls', async ({ page }) => {
  const html = readFileSync(SAMPLE_FILE, 'utf8');
  const data = JSON.parse(/<script type="application\/json" id="mg-project">(.*?)<\/script>/s.exec(html)![1]!) as Project;
  // Re-run `pnpm sample:export` if this fails.
  expect(data).toEqual(createSampleProject());

  await page.goto(pathToFileURL(SAMPLE_FILE).href);
  await expect(page).toHaveTitle('Three Orange Balls');
  await expect(page.locator('.mg-section')).toHaveCount(4);
  // The hero title rises in on load.
  await expect.poll(() => opacity(page, 'el_title'), { timeout: 4000 }).toBe(1);
  await checkSample(page, 'window');
  // The bubbles pop in when their section arrives.
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 4));
  for (let i = 1; i <= 6; i++) await expect.poll(() => opacity(page, `el_bubble_${i}`), { timeout: 4000 }).toBe(1);
});
