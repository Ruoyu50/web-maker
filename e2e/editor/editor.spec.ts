import { expect, test } from '@playwright/test';
import { clickStage, drag, drawShape, elements, layerNames, openEditor, stageToPage, state } from './helpers';

test.beforeEach(async ({ page }) => openEditor(page));

test('shows the editor shell', async ({ page }) => {
  await expect(page.getByTestId('project-name')).toHaveText('Untitled');
  await expect(page.getByTestId('section-list').locator('li')).toHaveCount(1);
  await expect(page.getByRole('tab', { name: 'Design' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Animate' })).toBeVisible();
  await expect(page.getByTestId('timeline')).not.toHaveClass(/is-open/);
  await expect(page.getByTestId('section-settings')).toBeVisible();
  const stage = page.locator('.mg-stage');
  await expect(stage).toHaveCSS('width', '1920px');
});

test('draws shapes, then undo/redo', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [400, 300]);
  await drawShape(page, 'o', [600, 100], [800, 300]);
  let els = await elements(page);
  expect(els.map((e) => e.type)).toEqual(['rect', 'ellipse']);
  expect(els[0]).toMatchObject({ x: 100, y: 100, width: 300, height: 200, tracks: [] });
  await expect(page.getByTestId('field-w').locator('input')).toHaveValue('200');
  expect(await layerNames(page)).toEqual(['Ellipse', 'Rectangle']);

  await page.keyboard.press('ControlOrMeta+z');
  expect((await elements(page)).map((e) => e.type)).toEqual(['rect']);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  els = await elements(page);
  expect(els).toHaveLength(2);
});

test('moves by dragging as a single undo step, and nudges with arrows', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [300, 300]);
  const before = (await state(page)).past;
  await drag(page, await stageToPage(page, 200, 200), await stageToPage(page, 400, 300));
  const [rect] = await elements(page);
  expect(rect!.x).toBeGreaterThan(250);
  expect((await state(page)).past).toBe(before + 1);

  await page.keyboard.press('Shift+ArrowLeft');
  expect((await elements(page))[0]!.x).toBe(rect!.x - 10);

  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  expect((await elements(page))[0]!.x).toBe(100);
});

test('multi-select with shift-click and marquee; inspector shows Mixed and edits all', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [200, 200]);
  await drawShape(page, 'r', [400, 300], [500, 400]);

  await clickStage(page, 150, 150);
  await clickStage(page, 450, 350, 'Shift');
  expect((await state(page)).selectedIds).toHaveLength(2);
  await expect(page.getByTestId('field-x').locator('input')).toHaveAttribute('placeholder', 'Mixed');
  await expect(page.getByTestId('field-w').locator('input')).toHaveValue('100');

  const y = page.getByTestId('field-y').locator('input');
  await y.fill('50');
  await y.press('Enter');
  expect((await elements(page)).map((e) => e.y)).toEqual([50, 50]);

  // Marquee from empty space selects both again.
  await clickStage(page, 1000, 800);
  expect((await state(page)).selectedIds).toHaveLength(0);
  await drag(page, await stageToPage(page, 50, 20), await stageToPage(page, 600, 500));
  expect((await state(page)).selectedIds).toHaveLength(2);

  const fill = page.getByTestId('field-fill').locator('input.field__input');
  await fill.fill('#ff0000');
  await fill.press('Enter');
  expect((await elements(page)).map((e) => (e as { style: { fill: string } }).style.fill)).toEqual(['#ff0000', '#ff0000']);
});

test('group, select into a group, ungroup', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [200, 200]);
  await drawShape(page, 'o', [300, 100], [400, 200]);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+g');
  let els = await elements(page);
  const group = els.find((e) => e.type === 'group')!;
  expect(group).toMatchObject({ x: 100, y: 100, width: 300, height: 100 });
  expect(els.filter((e) => e.parentId === group.id)).toHaveLength(2);
  expect(await layerNames(page)).toEqual(['Group 1', 'Ellipse', 'Rectangle']);

  // A click selects the group; double-click enters it.
  await clickStage(page, 150, 150);
  expect((await state(page)).selectedIds).toEqual([group.id]);
  const p = await stageToPage(page, 150, 150);
  await page.mouse.dblclick(p.x, p.y);
  const rect = els.find((e) => e.type === 'rect')!;
  expect((await state(page)).selectedIds).toEqual([rect.id]);

  // Moving the group moves both children.
  await clickStage(page, 1000, 800);
  await drag(page, await stageToPage(page, 150, 150), await stageToPage(page, 250, 150));
  els = await elements(page);
  expect(els.filter((e) => e.parentId === group.id).map((e) => e.x)).toEqual([200, 400]);

  await page.keyboard.press('ControlOrMeta+Shift+g');
  els = await elements(page);
  expect(els.some((e) => e.type === 'group')).toBe(false);
  expect((await state(page)).selectedIds).toHaveLength(2);
});

test('duplicate, copy/paste, cut and delete', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [200, 200]);
  await page.keyboard.press('ControlOrMeta+d');
  let els = await elements(page);
  expect(els).toHaveLength(2);
  expect(els[1]).toMatchObject({ x: 120, y: 120 });

  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(async () => (await elements(page)).length).toBe(3);

  await page.keyboard.press('ControlOrMeta+x');
  expect(await elements(page)).toHaveLength(2);
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(async () => (await elements(page)).length).toBe(3);

  await page.keyboard.press('Backspace');
  els = await elements(page);
  expect(els).toHaveLength(2);
  expect(new Set(els.map((e) => e.id)).size).toBe(2);
});

test('resizes from a corner handle and rotates from outside a corner', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [300, 300]);
  const handle = page.locator('[data-handle="1,1"]');
  const hb = (await handle.boundingBox())!;
  const from = { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 };
  const target = await stageToPage(page, 400, 350);
  await drag(page, from, target);
  let [r] = await elements(page);
  expect(r).toMatchObject({ x: 100, y: 100 });
  expect(r!.width).toBeGreaterThan(280);
  expect(r!.height).toBeGreaterThan(230);

  // Rotate zone sits on the corner, outside the handle; grab its outer part.
  const zone = (await page.locator('[data-handle="rotate"]').last().boundingBox())!;
  const start = { x: zone.x + 2, y: zone.y + zone.height - 2 };
  const c = await stageToPage(page, r!.x + r!.width / 2, r!.y + r!.height / 2);
  await page.keyboard.down('Shift');
  await drag(page, start, { x: c.x - (start.y - c.y), y: c.y + (start.x - c.x) });
  await page.keyboard.up('Shift');
  [r] = await elements(page);
  expect(Math.abs(r!.rotation) % 15).toBe(0);
  expect(r!.rotation).not.toBe(0);
});

test('lock and hide from the layer tree', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [300, 300]);
  const row = page.getByTestId('layer-row').first();
  await row.hover();
  await row.getByTestId('toggle-lock').click();
  expect((await elements(page))[0]!.locked).toBe(true);

  // Locked elements can't be picked on the canvas.
  await clickStage(page, 1000, 800);
  await clickStage(page, 200, 200);
  expect((await state(page)).selectedIds).toEqual([]);

  await row.hover();
  await row.getByTestId('toggle-hide').click();
  expect((await elements(page))[0]!.hidden).toBe(true);
  await expect(page.locator('.mg-stage .mg-el--rect')).toBeHidden();
});

test('reorders layers with bring-to-front and drag in the tree', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [200, 200]);
  await drawShape(page, 'o', [150, 150], [250, 250]);
  expect(await layerNames(page)).toEqual(['Ellipse', 'Rectangle']);
  await page.getByTestId('layer-row').nth(1).click();
  await page.keyboard.press('ControlOrMeta+Shift+BracketRight');
  expect(await layerNames(page)).toEqual(['Rectangle', 'Ellipse']);

  await page.getByTestId('layer-row').nth(0).dragTo(page.getByTestId('layer-row').nth(1), {
    targetPosition: { x: 40, y: 20 },
  });
  await expect.poll(() => layerNames(page)).toEqual(['Ellipse', 'Rectangle']);
});

test('align left with the toolbar', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [200, 200]);
  await drawShape(page, 'r', [400, 300], [500, 400]);
  await page.keyboard.press('ControlOrMeta+a');
  await page.getByTestId('align-left').click();
  expect((await elements(page)).map((e) => e.x)).toEqual([100, 100]);
});

test('edits text in place', async ({ page }) => {
  await drawShape(page, 't', [100, 100], [700, 200]);
  const editor = page.getByTestId('text-editor');
  await expect(editor).toBeFocused();
  await page.keyboard.type('Hello world');
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  const [t] = await elements(page);
  expect(t).toMatchObject({ type: 'text' });
  expect((t as { style: { text: string } }).style.text).toBe('Hello world');
  await expect(page.locator('.mg-stage .mg-el--text')).toHaveText('Hello world');
});

test('imports an image (compressed, inline) with alt text', async ({ page }) => {
  // 4x4 red PNG
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGP4z8CAB+GTG8HSALfKY52fTcuYAAAAAElFTkSuQmCC',
    'base64',
  );
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('tool-image').click();
  await (await chooser).setFiles({ name: 'red.png', mimeType: 'image/png', buffer: png });
  await expect.poll(async () => (await elements(page)).length).toBe(1);
  const { project } = await state(page);
  expect(project.assets[0]).toMatchObject({ width: 4, height: 4, kind: 'image' });
  expect(project.assets[0]!.dataUrl).toMatch(/^data:image\//);
  await expect(page.locator('.mg-stage img')).toHaveAttribute('src', /^data:image\//);

  await page.getByTestId('field-alt').fill('A red square');
  await page.getByTestId('field-alt').press('Enter');
  expect((await elements(page))[0]).toMatchObject({ alt: 'A red square' });
});

test('autosaves to IndexedDB and restores on reload', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [300, 300]);
  await page.getByTestId('project-name').click();
  await page.getByTestId('project-name-input').fill('My story');
  await page.getByTestId('project-name-input').press('Enter');
  await expect(page.getByTestId('save-status')).toHaveText('Saved');
  await page.reload();
  await openEditor(page);
  await expect(page.getByTestId('project-name')).toHaveText('My story');
  expect(await elements(page)).toHaveLength(1);
});

test('sections: add, switch, and each keeps its own elements', async ({ page }) => {
  await drawShape(page, 'r', [100, 100], [300, 300]);
  await page.getByTestId('add-section').click();
  await expect(page.getByTestId('section-list').locator('li')).toHaveCount(2);
  await expect(page.locator('.mg-stage .mg-el')).toHaveCount(0);
  await page.getByTestId('section-list').locator('li').first().click();
  await expect(page.locator('.mg-stage .mg-el')).toHaveCount(1);
});
