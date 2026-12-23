import { expect, test } from '@playwright/test';
import { createEllipse, createProject, createRect, createSection, createText, type Project } from '@mg/schema';
import { drag, load, openEditor, scrollScreens, scrollTo, scroller, sectionOffset, stagePoint, state } from './helpers';

/** Four sections, 5 screens in all, a marker element in each. */
function longPage(): Project {
  const p = createProject('Long');
  p.sections = [
    createSection('Hero', { height: 1 }),
    createSection('Middle', { height: 2, background: '#D9D4C7' }),
    createSection('Grid', { height: 1 }),
    createSection('Outro', { height: 1, background: '#111111' }),
  ];
  p.sections.forEach((s, i) => s.elements.push(createRect({ name: `Marker ${i}`, x: 100, y: 100, width: 200, height: 200 })));
  p.sections[0]!.elements.push(createText({ text: 'Hello', role: 'h1', x: 100, y: 400 }));
  return p;
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('draws shapes and text into the section under the pointer, with undo', async ({ page }) => {
  await load(page, longPage());
  await page.keyboard.press('o');
  await drag(page, await stagePoint(page, 0, 600, 300), await stagePoint(page, 0, 800, 500));
  let s = await state(page);
  const circle = s.project.sections[0]!.elements.at(-1)!;
  expect(circle.type).toBe('ellipse');
  expect(circle.width).toBeGreaterThan(190);

  await page.keyboard.press('t');
  await page.mouse.click(...Object.values(await stagePoint(page, 0, 900, 100)) as [number, number]);
  await page.keyboard.type('Gather');
  await page.keyboard.press('Escape');
  s = await state(page);
  const text = s.project.sections[0]!.elements.at(-1)!;
  expect(text.type === 'text' && text.style.text).toBe('Gather');
  // Text height follows the rendered text.
  expect(text.height).toBeGreaterThan(20);

  // Undo: the typing, the text box, the circle.
  for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+z');
  s = await state(page);
  expect(s.project.sections[0]!.elements).toHaveLength(2);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect((await state(page)).project.sections[0]!.elements).toHaveLength(3);
});

test('dragging snaps to the section center and to other elements', async ({ page }) => {
  const p = longPage();
  const ball = createEllipse({ x: 300, y: 600, width: 100, height: 100 });
  p.sections[0]!.elements.push(ball);
  await load(page, p);
  // Ball center at 350 → move by ~367 lands 3 px off the page center (720): snaps.
  await drag(page, await stagePoint(page, 0, 350, 650), await stagePoint(page, 0, 717, 653));
  let el = (await state(page)).project.sections[0]!.elements.find((e) => e.id === ball.id)!;
  expect(el.x + el.width / 2).toBe(720);
  // Top edge to Marker 0's top (y = 100), 3 px off.
  await drag(page, await stagePoint(page, 0, 720, 650), await stagePoint(page, 0, 720, 153));
  el = (await state(page)).project.sections[0]!.elements.find((e) => e.id === ball.id)!;
  expect(el.y).toBe(100);
});

test('edits sections: height, background, order, delete', async ({ page }) => {
  await load(page, longPage());
  await page.getByTestId('section-chip').first().click();
  const panel = page.getByTestId('floating-panel');
  await expect(panel).toBeVisible();
  const height = panel.getByTestId('field-section-height').locator('input');
  await height.fill('2');
  await height.press('Enter');
  await panel.getByTestId('field-background').getByRole('button', { name: 'Background #FF5A1F' }).click();
  let s = await state(page);
  expect(s.project.sections[0]).toMatchObject({ height: 2, background: '#FF5A1F' });
  // The page grew by one screen.
  const total = await scroller(page).evaluate((el) => (el.scrollHeight - el.clientHeight) / parseFloat(getComputedStyle(el.querySelector('.mg-page')!).getPropertyValue('--mg-vh')));
  expect(total).toBeCloseTo(5, 1);

  await panel.getByRole('button', { name: 'Move section down' }).click();
  s = await state(page);
  expect(s.project.sections.map((x) => x.name)).toEqual(['Middle', 'Hero', 'Grid', 'Outro']);
  await panel.getByTestId('delete-section').click();
  s = await state(page);
  expect(s.project.sections.map((x) => x.name)).toEqual(['Middle', 'Grid', 'Outro']);
});

test('an element dropped on another section moves into it', async ({ page }) => {
  await load(page, longPage());
  const marker = (await state(page)).project.sections[0]!.elements[0]!;
  // Scroll a little so Hero's marker and the top of Middle are both on screen, then drag
  // the marker (grabbed 150 px below its top) to 80 px into Middle (clear of the bottom edge,
  // where the page would start to auto-scroll, and of any snap line).
  await scrollTo(page, 200);
  await drag(page, await stagePoint(page, 0, 200, 250), await stagePoint(page, 1, 200, 80));
  const s = await state(page);
  expect(s.project.sections[0]!.elements.some((e) => e.id === marker.id)).toBe(false);
  const moved = s.project.sections[1]!.elements.find((e) => e.id === marker.id)!;
  expect(Math.abs(moved.y - -70)).toBeLessThanOrEqual(3);
  expect(s.sectionId).toBe(s.project.sections[1]!.id);
});

test('Tab toggles Edit and Preview and keeps the scroll position both ways', async ({ page }) => {
  await load(page, longPage());
  await expect(page.getByTestId('toggle-preview')).toBeVisible();
  // Mid-way through the 2-screen Middle section.
  await scrollScreens(page, 1.7);
  const before = await sectionOffset(page, 1);

  await page.keyboard.press('Tab');
  await expect(page.getByTestId('toggle-edit')).toBeVisible();
  await expect(page.locator('.topbar')).toHaveCount(0);
  await expect(page.locator('.overlay')).toHaveCount(0);
  expect(await sectionOffset(page, 1)).toBeCloseTo(before, 2);

  // Scroll in Preview, then go back to Edit with the button.
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => sectionOffset(page, 1)).not.toBeCloseTo(before, 2);
  const inPreview = await sectionOffset(page, 2);
  await page.getByTestId('toggle-edit').click();
  await expect(page.locator('.topbar')).toBeVisible();
  expect(await sectionOffset(page, 2)).toBeCloseTo(inPreview, 2);
  expect((await state(page)).mode).toBe('edit');
});

test('multi-select with a marquee, duplicate and delete', async ({ page }) => {
  const p = longPage();
  p.sections[2]!.elements.push(createRect({ x: 400, y: 100, width: 200, height: 200 }));
  await load(page, p);
  await scroller(page).evaluate((el) => el.querySelectorAll('.mg-section')[2]!.scrollIntoView());
  await drag(page, await stagePoint(page, 2, 50, 50), await stagePoint(page, 2, 700, 350));
  let s = await state(page);
  expect(s.selectedIds).toHaveLength(2);
  await page.keyboard.press('ControlOrMeta+d');
  s = await state(page);
  expect(s.project.sections[2]!.elements).toHaveLength(4);
  await page.keyboard.press('Backspace');
  s = await state(page);
  expect(s.project.sections[2]!.elements).toHaveLength(2);
});
