import { expect, test } from '@playwright/test';
import { mixedProject, motion, openPage, scrollTo, sectionState, sectionTop } from './fixtures';

/*
 * The page runtime (play.html = the engine without the editor) with one page that mixes all
 * four templates: Intro (auto) · Steps (click) · Story (scrollPinned) · Gallery (scrollTrigger).
 */

const INTRO = 0;
const STEPS = 1;
const STORY = 2;
const GALLERY = 3;

test('one page mixes templates, in order', async ({ page }) => {
  await openPage(page, mixedProject());
  const templates = await page.locator('.mg-section').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.template));
  expect(templates).toEqual(['auto', 'click', 'scrollPinned', 'scrollTrigger']);
});

test('auto: the first section plays on load; a later one waits until it is scrolled to', async ({ page }) => {
  const project = mixedProject();
  await openPage(page, project);
  const hello = project.sections[INTRO]!.elements[0]!.id;
  await expect.poll(async () => (await motion(page, INTRO, hello)).opacity).toBe(1);
  // Further down, the click section hasn't started yet.
  expect((await sectionState(page, STEPS)).entered).toBe(false);
});

test('click: first step on entering, then click / → / ← move between steps', async ({ page }) => {
  const project = mixedProject();
  const [one, two, three] = project.sections[STEPS]!.elements.map((e) => e.id);
  await openPage(page, project, { sectionId: project.sections[STEPS]!.id });

  const steps = await page.evaluate(() => (window as any).__mgPage.sections[1].player.steps);
  // Entrances of Two and Three, then Three's exit (after the 1 s minimum hold) waits for its own click.
  expect(steps).toEqual([1, 2, 4, 5]);
  await expect.poll(() => sectionState(page, STEPS)).toMatchObject({ step: 0, time: 1 });
  expect((await motion(page, STEPS, one!)).opacity).toBe(1);
  expect((await motion(page, STEPS, two!)).opacity).toBe(0);

  await page.locator('.mg-section').nth(STEPS).locator('.mg-frame').click();
  await expect.poll(() => sectionState(page, STEPS)).toMatchObject({ step: 1, time: 2 });
  expect((await motion(page, STEPS, two!)).opacity).toBe(1);

  await page.keyboard.press('ArrowRight');
  await expect.poll(() => sectionState(page, STEPS)).toMatchObject({ step: 2, time: 4 });
  expect((await motion(page, STEPS, three!)).opacity).toBe(1);

  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => sectionState(page, STEPS)).toMatchObject({ step: 1, time: 2 });
  expect((await motion(page, STEPS, three!)).opacity).toBe(0);

  // Past the last step nothing happens.
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(() => sectionState(page, STEPS)).toMatchObject({ step: 3, time: 5 });
  expect((await motion(page, STEPS, three!)).opacity).toBe(0); // it has left
});

test('scrollPinned: the stage pins and scroll position is timeline position, both ways', async ({ page }) => {
  const project = mixedProject();
  const mover = project.sections[STORY]!.elements[0]!.id;
  await openPage(page, project);
  const top = await sectionTop(page, STORY);
  const vh = await page.evaluate(() => window.innerHeight);
  const length = 2 * vh; // scrollLength = 2 viewport heights
  const frame = page.locator('.mg-section').nth(STORY).locator('.mg-frame');

  await scrollTo(page, top + length / 2);
  await expect.poll(() => sectionState(page, STORY).then((s) => s.time)).toBeCloseTo(1, 1);
  expect((await frame.boundingBox())!.y).toBeCloseTo(0, 0); // pinned
  expect((await motion(page, STORY, mover)).x).toBeCloseTo(-200, -1);

  // Scrolling back up plays it backwards.
  await scrollTo(page, top + length / 4);
  await expect.poll(() => sectionState(page, STORY).then((s) => s.time)).toBeCloseTo(0.5, 1);
  expect((await frame.boundingBox())!.y).toBeCloseTo(0, 0);

  await scrollTo(page, top + length + 10);
  await expect.poll(() => sectionState(page, STORY).then((s) => s.time)).toBe(2);
  expect((await motion(page, STORY, mover)).x).toBe(0);
});

test('fast scrolling to the bottom and back leaves every section in a consistent state', async ({ page }) => {
  const project = mixedProject();
  const [mover, fader] = project.sections[STORY]!.elements.map((e) => e.id);
  const gallery = project.sections[GALLERY]!.elements.map((e) => e.id);
  await openPage(page, project);
  await page.mouse.move(700, 450);

  // Big wheel flicks all the way down…
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 2500);
  await expect.poll(() => page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2)).toBe(true);
  await expect.poll(() => sectionState(page, STORY).then((s) => s.time)).toBe(2);
  expect(await motion(page, STORY, mover!)).toMatchObject({ x: 0, opacity: 1 });
  expect((await motion(page, STORY, fader!)).opacity).toBe(1);
  // …every gallery element has played once, even the ones scrolled past in one jump.
  for (const id of gallery) await expect.poll(async () => (await motion(page, GALLERY, id)).opacity).toBe(1);

  // …and straight back up.
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -2500);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(() => sectionState(page, STORY).then((s) => s.time)).toBe(0);
  expect((await motion(page, STORY, mover!)).x).toBe(-400);
  expect((await motion(page, STORY, fader!)).opacity).toBe(0);
  // Played once: the gallery stays shown.
  for (const id of gallery) expect((await motion(page, GALLERY, id)).opacity).toBe(1);

  // Instant jumps (scrollTo) both ways.
  await scrollTo(page, 1e6);
  await expect.poll(() => sectionState(page, STORY).then((s) => s.time)).toBe(2);
  await scrollTo(page, 0);
  await expect.poll(() => sectionState(page, STORY).then((s) => s.time)).toBe(0);
});

test('scrollTrigger: each element plays once when it enters the viewport', async ({ page }) => {
  const project = mixedProject();
  const [top, middle, bottom] = project.sections[GALLERY]!.elements.map((e) => e.id);
  await openPage(page, project, { sectionId: project.sections[GALLERY]!.id });
  await expect.poll(async () => (await motion(page, GALLERY, top!)).opacity).toBe(1);
  expect((await motion(page, GALLERY, middle!)).opacity).toBe(0);
  expect((await motion(page, GALLERY, bottom!)).opacity).toBe(0);

  const middleNode = page.locator(`[data-el-id="${middle}"]`);
  await middleNode.scrollIntoViewIfNeeded();
  await expect.poll(async () => (await motion(page, GALLERY, middle!)).opacity).toBe(1);
  expect((await motion(page, GALLERY, bottom!)).opacity).toBe(0);
});

test('prefers-reduced-motion: entrances become plain fades, loops stay still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const project = mixedProject();
  const intro = project.sections[INTRO]!;
  intro.elements[0]!.tracks.push({ ...intro.elements[0]!.tracks[0]!, id: 'trk_loop', kind: 'loop', effect: { id: 'float', params: {} } });
  const mover = project.sections[STORY]!.elements[0]!.id;
  await openPage(page, project);
  expect(await page.evaluate(() => (window as any).__mgPage.reducedMotion)).toBe(true);

  // The pinned slide only fades: no horizontal travel at any scroll position.
  const top = await sectionTop(page, STORY);
  const vh = await page.evaluate(() => window.innerHeight);
  await scrollTo(page, top + vh);
  await expect.poll(() => sectionState(page, STORY).then((s) => s.time)).toBeCloseTo(1, 1);
  const m = await motion(page, STORY, mover);
  expect(m.x).toBe(0);
  expect(m.opacity).toBeCloseTo(0.5, 1);

  await scrollTo(page, 0);
  await page.waitForTimeout(1500);
  expect((await motion(page, INTRO, intro.elements[0]!.id)).lpY).toBe(0);
});
