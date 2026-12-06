import { expect, type Page } from '@playwright/test';
import type { Element, Project } from '@mg/schema';

/** Snapshot of editor state via the dev-only window.__mg hook. */
export async function state(page: Page): Promise<{ project: Project; selectedIds: string[]; past: number }> {
  return page.evaluate(() => {
    const mg = (window as unknown as { __mg: any }).__mg;
    const d = mg.useDocument.getState();
    return { project: d.project, selectedIds: mg.useUi.getState().selectedIds, past: d.past.length };
  });
}

export async function elements(page: Page): Promise<Element[]> {
  const s = await state(page);
  return s.project.sections[0]!.elements;
}

export async function openEditor(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('canvas')).toBeVisible();
  await expect(page.getByTestId('stage-editor')).toBeAttached();
  // Whole-pixel mapping (even stage coords → integer page coords): WebKit rounds mouse
  // positions, which otherwise shifts drawn shapes by a stage pixel or two.
  await page.evaluate(() => (window as unknown as { __mg: any }).__mg.useUi.getState().set({ zoom: 0.5, panX: 20, panY: 20 }));
}

/** Page coordinates of a stage point, using the current zoom/pan. */
export async function stageToPage(page: Page, x: number, y: number) {
  const box = (await page.getByTestId('canvas').boundingBox())!;
  const { zoom, panX, panY } = await page.evaluate(() => {
    const ui = (window as unknown as { __mg: any }).__mg.useUi.getState();
    return { zoom: ui.zoom, panX: ui.panX, panY: ui.panY };
  });
  return { x: box.x + panX + x * zoom, y: box.y + panY + y * zoom };
}

export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, opts: { shift?: boolean } = {}) {
  if (opts.shift) await page.keyboard.down('Shift');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  if (opts.shift) await page.keyboard.up('Shift');
}

/** Draw a shape with a tool key by dragging between two stage points. */
export async function drawShape(page: Page, key: 'r' | 'o' | 't', a: [number, number], b: [number, number]) {
  await page.keyboard.press(key);
  await drag(page, await stageToPage(page, ...a), await stageToPage(page, ...b));
}

export async function clickStage(page: Page, x: number, y: number, modifier?: 'Shift' | 'ControlOrMeta') {
  const p = await stageToPage(page, x, y);
  await page.mouse.move(p.x, p.y);
  if (modifier) await page.keyboard.down(modifier);
  await page.mouse.click(p.x, p.y);
  if (modifier) await page.keyboard.up(modifier);
}

export const layerNames = (page: Page) => page.getByTestId('layer-row').locator('.layer-row__name').allTextContents();
