import { expect, test, type Page } from '@playwright/test';
import { openEditor, scroller, scrollTo, state } from './helpers';

const rows = (page: Page) => page.getByTestId('page-row');
const row = (page: Page, name: string) => rows(page).filter({ hasText: name });
const pageName = (page: Page) => page.getByTestId('project-name');

async function openList(page: Page) {
  await page.getByTestId('pages').click();
  await expect(page.getByTestId('pages-menu')).toBeVisible();
}

async function rename(page: Page, name: string) {
  await pageName(page).click();
  await page.getByTestId('project-name-input').fill(name);
  await page.keyboard.press('Enter');
  await expect(pageName(page)).toHaveText(name);
}

async function newPage(page: Page, name: string) {
  await openList(page);
  await page.getByTestId('new-page').click();
  await expect(page.getByTestId('pages-menu')).toBeHidden();
  await expect(pageName(page)).toHaveText('Untitled');
  await rename(page, name);
}

async function goTo(page: Page, name: string) {
  await openList(page);
  await row(page, name).locator('.pages__open').click();
  await expect(pageName(page)).toHaveText(name);
}

async function addRect(page: Page) {
  await page.keyboard.press('r');
  await scroller(page).click({ position: { x: 400, y: 300 } });
}

const elementCount = async (page: Page) => (await state(page)).project.sections.flatMap((s) => s.elements).length;

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('new page, switch straight after a change, come back, reload', async ({ page }) => {
  await rename(page, 'First');
  await newPage(page, 'Second');
  await openList(page);
  await expect(rows(page)).toHaveCount(2);
  // Most recently used first, the open one marked.
  await expect(rows(page).first()).toContainText('Second');
  await expect(rows(page).first()).toContainText('Current');
  await expect(row(page, 'First')).not.toContainText('Current');
  await expect(row(page, 'First')).toContainText('Today');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pages-menu')).toBeHidden();

  // Change the page and leave within the autosave delay.
  await addRect(page);
  expect(await elementCount(page)).toBe(1);
  await goTo(page, 'First');
  expect(await elementCount(page)).toBe(0);
  const s = await state(page);
  expect(s.selectedIds).toEqual([]);
  expect(s.sectionId).toBe(s.project.sections[0]!.id);
  await expect(page.getByTestId('undo')).toBeDisabled();

  await goTo(page, 'Second');
  expect(await elementCount(page)).toBe(1);

  // Opening counts as use: the page that was open last comes back after a reload.
  await goTo(page, 'First');
  await page.reload();
  await expect(pageName(page)).toHaveText('First');
  await goTo(page, 'Second');
  expect(await elementCount(page)).toBe(1);
});

test('text still being typed is kept when switching pages', async ({ page }) => {
  await rename(page, 'First');
  await newPage(page, 'Second');
  await page.keyboard.press('t');
  await scroller(page).click({ position: { x: 400, y: 300 } });
  if (!(await page.getByTestId('text-editor').isVisible())) await page.locator('[data-mg-el]').first().dblclick();
  await page.getByTestId('text-editor').fill('Half a sentence');
  await goTo(page, 'First');
  await goTo(page, 'Second');
  await expect(page.locator('[data-mg-el]')).toHaveText('Half a sentence');
});

test('open the sample without a question, go back to the page, and start at the top', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', (d) => {
    dialogs++;
    void d.dismiss();
  });
  await rename(page, 'Mine');
  await addRect(page);
  await page.getByTestId('open-sample').click();
  await expect(pageName(page)).toHaveText('Three Orange Balls');
  expect(dialogs).toBe(0);
  await scrollTo(page, 900);
  await goTo(page, 'Mine');
  expect(await elementCount(page)).toBe(1);
  await goTo(page, 'Three Orange Balls');
  await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBe(0);
});

test('delete another page, the open page, and the last page', async ({ page }) => {
  await rename(page, 'First');
  await newPage(page, 'Second');
  await newPage(page, 'Third');
  await openList(page);

  // Cancel keeps it. The question names the page and says it is final.
  let message = '';
  page.once('dialog', (d) => {
    message = d.message();
    void d.dismiss();
  });
  await page.getByLabel('Delete First').click();
  expect(message).toContain('First');
  expect(message).toContain('can’t be undone');
  await expect(rows(page)).toHaveCount(3);

  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Delete First').click();
  await expect(rows(page)).toHaveCount(2);
  await expect(pageName(page)).toHaveText('Third');

  // The open page, right after a change: autosave must not bring it back.
  await page.keyboard.press('Escape');
  await addRect(page);
  await openList(page);
  await page.getByLabel('Delete Third').click();
  await expect(pageName(page)).toHaveText('Second');
  await expect(rows(page)).toHaveCount(1);
  await page.waitForTimeout(700);
  await page.reload();
  await expect(pageName(page)).toHaveText('Second');
  await openList(page);
  await expect(rows(page)).toHaveCount(1);

  await page.getByLabel('Delete Second').click();
  await expect(pageName(page)).toHaveText('Untitled');
  await expect(rows(page)).toHaveCount(1);
  expect(await elementCount(page)).toBe(0);
});

test('a failed save keeps the page open and says so', async ({ page }) => {
  await rename(page, 'First');
  await newPage(page, 'Second');
  await expect(page.getByTestId('save-status')).toHaveText('Saved');
  await page.evaluate(() => {
    const w = window as unknown as { realPut: IDBObjectStore['put'] };
    w.realPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await addRect(page);
  await openList(page);
  await row(page, 'First').locator('.pages__open').click();
  await expect(page.getByTestId('problem')).toContainText('Couldn’t save “Second”');
  await expect(pageName(page)).toHaveText('Second');
  expect(await elementCount(page)).toBe(1);

  await page.evaluate(() => {
    IDBObjectStore.prototype.put = (window as unknown as { realPut: IDBObjectStore['put'] }).realPut;
  });
  await row(page, 'First').locator('.pages__open').click();
  await expect(pageName(page)).toHaveText('First');
  await expect(page.getByTestId('problem')).toBeHidden();
  await goTo(page, 'Second');
  expect(await elementCount(page)).toBe(1);
});

test('a page that cannot be read is reported and kept', async ({ page }) => {
  await rename(page, 'Broken');
  await newPage(page, 'Good');
  await expect(page.getByTestId('save-status')).toHaveText('Saved');
  // Damage "Broken" in the real database and make it the most recent page.
  await page.evaluate(
    () =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('mg-scroll');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('projects', 'readwrite');
          const store = tx.objectStore('projects');
          const all = store.getAll();
          all.onsuccess = () => {
            const broken = all.result.find((r) => r.name === 'Broken');
            store.put({ ...broken, updatedAt: Date.now() + 1000, data: { version: 3 } });
          };
          tx.oncomplete = () => {
            open.result.close();
            done();
          };
        };
      }),
  );
  await page.reload();
  await expect(pageName(page)).toHaveText('Good');
  await expect(page.getByTestId('problem')).toContainText('Couldn’t open “Broken”');
  await openList(page);
  await expect(rows(page)).toHaveCount(2);
  await page.getByLabel('Dismiss').click();
  await openList(page);
  await row(page, 'Broken').locator('.pages__open').click();
  await expect(page.getByTestId('problem')).toContainText('Couldn’t open “Broken”');
  await expect(pageName(page)).toHaveText('Good');
  await expect(rows(page)).toHaveCount(2);
});
