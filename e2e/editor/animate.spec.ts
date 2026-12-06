import { expect, test, type Page } from '@playwright/test';
import { drag, drawShape, elements, openEditor, stageToPage, state } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => indexedDB.deleteDatabase('mg-tool'));
  await openEditor(page);
});

async function threeRects(page: Page) {
  await drawShape(page, 'r', [200, 300], [400, 500]);
  await drawShape(page, 'r', [800, 300], [1000, 500]);
  await drawShape(page, 'r', [1400, 300], [1600, 500]);
}

const animateTab = (page: Page) => page.getByRole('tab', { name: 'Animate' }).click();
const cards = (page: Page) => page.getByTestId('track-card');

test('adds an in-track, picks effect, direction, feel and advanced numbers', async ({ page }) => {
  await drawShape(page, 'r', [200, 300], [400, 500]);
  await animateTab(page);
  await page.getByTestId('add-in').click();
  await expect(cards(page)).toHaveCount(1);

  await page.getByTestId('effect-slide').click();
  await page.getByTestId('param-direction').locator('select').selectOption('left');
  await page.getByTestId('feel-picker').getByRole('radio', { name: 'Bouncy' }).click();
  let [el] = await elements(page);
  expect(el!.tracks[0]).toMatchObject({
    kind: 'in',
    effect: { id: 'slide', params: { direction: 'left' } },
    feel: { kind: 'preset', presetId: 'feel-bouncy' },
    timing: { mode: 'afterPrevious', offset: 0 },
    stagger: null,
  });

  await page.getByTestId('advanced-toggle').click();
  await expect(page.getByTestId('ease-curve')).toBeVisible();
  const duration = page.getByTestId('adv-duration').locator('input');
  await duration.fill('1.5');
  await duration.press('Enter');
  await page.getByTestId('adv-delay').locator('input').fill('0.25');
  await page.getByTestId('adv-delay').locator('input').press('Enter');
  [el] = await elements(page);
  expect(el!.tracks[0]!.feel).toMatchObject({ kind: 'custom', duration: 1.5, ease: 'back.out(1.8)' });
  expect(el!.tracks[0]!.timing.offset).toBe(0.25);

  await page.getByTestId('save-feel').click();
  const s = await state(page);
  const saved = s.project.feels.find((f) => f.name === 'My feel 1');
  expect(saved).toMatchObject({ duration: 1.5, builtIn: false });
  expect(s.project.sections[0]!.elements[0]!.tracks[0]!.feel).toEqual({ kind: 'preset', presetId: saved!.id });
  await expect(page.getByTestId('feel-picker').getByRole('radio', { name: 'My feel 1' })).toHaveAttribute('aria-checked', 'true');
});

test('a multi-selection gets one staggered batch; "Edit this one" detaches a member', async ({ page }) => {
  await threeRects(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+a');
  await animateTab(page);
  await page.getByTestId('add-in').click();
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByTestId('batch-count')).toHaveText('×3');

  await page.getByTestId('stagger-order').locator('select').selectOption('centerOut');
  await page.getByTestId('stagger-interval').locator('input').fill('0.2');
  await page.getByTestId('stagger-interval').locator('input').press('Enter');
  await page.getByTestId('effect-scale').click();
  let els = await elements(page);
  for (const e of els) {
    expect(e.tracks[0]).toMatchObject({ effect: { id: 'scale' }, stagger: { target: 'batch', order: 'centerOut', interval: 0.2 } });
  }
  const batchId = els[0]!.tracks[0]!.stagger!.batchId;
  expect(els.every((e) => e.tracks[0]!.stagger!.batchId === batchId)).toBe(true);

  // Select just the middle one: the card still shows the whole batch.
  await page.keyboard.press('Escape');
  const p = await stageToPage(page, 900, 400);
  await page.mouse.click(p.x, p.y);
  await expect(page.getByTestId('batch-count')).toHaveText('×3');
  await page.getByTestId('batch-toggle').getByRole('button', { name: 'Edit this one' }).click();
  await page.getByTestId('effect-blurFade').click();

  els = await elements(page);
  expect(els[1]!.tracks[0]).toMatchObject({ effect: { id: 'blurFade' }, stagger: null });
  expect(els[0]!.tracks[0]).toMatchObject({ effect: { id: 'scale' }, stagger: { batchId } });
  expect(els[2]!.tracks[0]).toMatchObject({ effect: { id: 'scale' }, stagger: { batchId } });
  await expect(page.getByTestId('batch-toggle')).toHaveCount(0);
});

test('hovering an effect tile plays it with the engine', async ({ page }) => {
  await drawShape(page, 'r', [200, 300], [400, 500]);
  await animateTab(page);
  await page.getByTestId('add-in').click();
  const tile = page.getByTestId('effect-slide');
  const node = tile.locator('.mg-el');
  await expect(node).toHaveCSS('translate', 'none');
  await tile.hover();
  // While playing, the mini element is offset and partly transparent.
  await expect.poll(() => node.evaluate((n) => (n as HTMLElement).style.getPropertyValue('translate'))).not.toBe('');
  await page.mouse.move(0, 0);
  await expect.poll(() => node.evaluate((n) => (n as HTMLElement).style.getPropertyValue('translate'))).toBe('');
});

test('dragging the canvas In marker sets a custom slide offset (one undo step)', async ({ page }) => {
  await drawShape(page, 'r', [200, 300], [400, 500]);
  await animateTab(page);
  await page.getByTestId('add-in').click();
  await page.getByTestId('effect-slide').click();
  const marker = page.getByTestId('marker-in');
  await expect(marker).toBeVisible();
  await expect(marker).toContainText('In');

  const past = (await state(page)).past;
  // Default "from bottom" by 120 px: marker center = element center + (0, 120) in stage px.
  const from = await stageToPage(page, 300, 520);
  const to = await stageToPage(page, 100, 520);
  await drag(page, from, to);
  const [el] = await elements(page);
  expect(el!.tracks[0]!.effect.params).toMatchObject({ direction: 'custom', dx: -200, dy: 120 });
  expect((await state(page)).past).toBe(past + 1);
  await expect(page.getByTestId('param-direction').locator('select')).toHaveValue('custom');

  // Out marker appears for a slide out-track (which reuses the in effect).
  await page.getByTestId('add-out').click();
  await expect(page.getByTestId('marker-out')).toBeVisible();

  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  expect((await elements(page))[0]!.tracks[0]!.effect.params.direction).toBeUndefined();
});

test('timeline: bars per element, drag to delay, drag the handle to reorder', async ({ page }) => {
  await threeRects(page);
  await animateTab(page);
  // Animate the three one at a time: the last drawn (selected) first.
  for (const [x, y] of [[1500, 400], [300, 400], [900, 400]] as const) {
    const p = await stageToPage(page, x, y);
    await page.mouse.click(p.x, p.y);
    await page.getByTestId('add-in').click();
  }
  await page.getByTestId('timeline-toggle').click();
  const rows = page.getByTestId('timeline-row');
  await expect(rows).toHaveCount(3);
  let els = await elements(page);
  const order = () => rows.evaluateAll((rs) => rs.map((r) => r.getAttribute('data-element-id')));
  expect(await order()).toEqual([els[2]!.id, els[0]!.id, els[1]!.id]);

  // Drag the first bar right by ~1 s (lane spans `total` seconds).
  const bar = rows.nth(0).getByTestId('timeline-bar');
  const laneBox = (await rows.nth(0).locator('.tl-row__lane').boundingBox())!;
  const total = 3; // 3 × 0.8 s = 2.4 s → ceil(2.9) = 3
  const b = (await bar.boundingBox())!;
  const start = { x: b.x + 10, y: b.y + b.height / 2 };
  await drag(page, start, { x: start.x + laneBox.width / total, y: start.y });
  els = await elements(page);
  expect(els[2]!.tracks[0]!.timing.offset).toBeCloseTo(1, 1);

  // Move the last row to the top.
  const handle = rows.nth(2).getByTestId('timeline-handle');
  const h = (await handle.boundingBox())!;
  const top = (await rows.nth(0).boundingBox())!;
  await drag(page, { x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: h.x + h.width / 2, y: top.y + 2 });
  els = await elements(page);
  expect(await order()).toEqual([els[1]!.id, els[2]!.id, els[0]!.id]);
  expect((await state(page)).project.sections[0]!.sequence).toEqual([els[1]!.id, els[2]!.id, els[0]!.id]);
});

test('preview plays the section with the real engine', async ({ page }) => {
  await drawShape(page, 'r', [200, 300], [400, 500]);
  await animateTab(page);
  await page.getByTestId('add-in').click();
  await page.getByTestId('add-emphasis').click();
  await page.getByText('▶ Play').click();
  await expect(page.getByTestId('preview-overlay')).toBeVisible();
  const node = page.getByTestId('stage-player').locator('.mg-el');
  // Fade 0.8 s + pulse 0.8 s.
  await expect(page.getByTestId('playback-time')).toContainText('/ 1.60 s');
  await expect.poll(() => page.evaluate(() => (window as any).__mgPlayer.time()), { timeout: 5000 }).toBeGreaterThan(1.59);
  await expect(node).toHaveCSS('filter', 'none');

  // Scrub back to the start: the element is in its "away" state again.
  await page.evaluate(() => (window as any).__mgPlayer.seek(0));
  await expect(node).toHaveCSS('filter', 'opacity(0)');
  await page.evaluate(() => (window as any).__mgPlayer.seek(0.4));
  expect(await node.evaluate((n) => (n as HTMLElement).style.filter)).toMatch(/^opacity\(0\.\d+\)$/);
  await page.getByTestId('play-toggle').click();
  await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-label', 'Pause');

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('preview-overlay')).toHaveCount(0);
  // The editor canvas never shows motion.
  await expect(page.getByTestId('stage-editor').locator('.mg-el')).toHaveCSS('filter', 'none');
});

test('track enable toggle, delete, and undo', async ({ page }) => {
  await drawShape(page, 'r', [200, 300], [400, 500]);
  await animateTab(page);
  await page.getByTestId('add-loop').click();
  await expect(cards(page)).toHaveAttribute('data-kind', 'loop');
  await page.getByTestId('effect-float').click();
  await cards(page).getByLabel('Enabled').uncheck();
  expect((await elements(page))[0]!.tracks[0]).toMatchObject({ enabled: false, effect: { id: 'float' } });
  await page.getByTestId('delete-track').click();
  await expect(cards(page)).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(cards(page)).toHaveCount(1);
});
