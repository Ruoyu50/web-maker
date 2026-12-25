import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject, type Project } from '@mg/schema';
import { formatWhen } from '../src/lib/when';
import { openLastProject, startAutosave, type Autosave } from '../src/storage/autosave';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import type { ProjectStorage } from '../src/storage/types';
import { useDocument } from '../src/store/documentStore';
import { deletePage, initPages, newPage, openPageById, openSample } from '../src/store/pages';
import { useUi } from '../src/store/uiStore';

const DELAY = 30;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const doc = () => useDocument.getState();
const current = () => doc().project!;
const rename = (name: string) => doc().commit((p) => void (p.name = name));

let storage: ProjectStorage;
let autosave: Autosave;
let a: Project;
let b: Project;
let scrolledToTop = 0;

const names = async () => (await storage.list()).map((p) => p.name);

/** Two stored pages, "A" open and "B" older. */
beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  storage = createMemoryStorage();
  a = { ...createProject('A'), updatedAt: 2 };
  b = { ...createProject('B'), updatedAt: 1 };
  await storage.save(a);
  await storage.save(b);
  doc().load(a);
  useUi.getState().set({ sectionId: a.sections[0]!.id, selectedIds: [], ghosts: [], problem: null, switching: false });
  autosave = startAutosave(storage, DELAY);
  scrolledToTop = 0;
  initPages(storage, autosave, () => scrolledToTop++);
});
afterEach(() => {
  autosave.stop();
  vi.restoreAllMocks();
});

describe('switching pages', () => {
  it('stores a change made just before leaving, and shows it on return', async () => {
    rename('A edited');
    expect(await openPageById(b.id, 'B')).toBe(true);
    expect(current().id).toBe(b.id);
    expect((await storage.load(a.id))?.name).toBe('A edited');
    expect(await openPageById(a.id, 'A edited')).toBe(true);
    expect(current().name).toBe('A edited');
  });

  it('stores an edit that is still in progress', async () => {
    doc().beginGesture();
    doc().updateGesture((p) => void (p.name = 'typing'));
    await openPageById(b.id, 'B');
    expect((await storage.load(a.id))?.name).toBe('typing');
  });

  it('stores a change that arrives while the next page is being prepared', async () => {
    const touch = storage.touch;
    let first = true;
    storage.touch = async (id, at) => {
      if (first) rename('late');
      first = false;
      return touch(id, at);
    };
    await openPageById(b.id, 'B');
    expect(current().id).toBe(b.id);
    expect((await storage.load(a.id))?.name).toBe('late');
    expect(await names()).toEqual(['B', 'late']);
  });

  it('waits for a save that is already running', async () => {
    const save = storage.save;
    storage.save = async (p) => {
      await wait(40);
      return save(p);
    };
    rename('one');
    await wait(DELAY + 10); // autosave of "one" is running
    rename('two');
    await openPageById(b.id, 'B');
    expect((await storage.load(a.id))?.name).toBe('two');
  });

  it('starts with a clean slate', async () => {
    rename('A2');
    useUi.getState().set({ selectedIds: ['x'], ghosts: [{ id: 'x', phase: 'enter' }], sectionSelected: true, tool: 'rect' });
    await openPageById(b.id, 'B');
    expect(scrolledToTop).toBe(1);
    expect(doc().past).toEqual([]);
    expect(doc().future).toEqual([]);
    expect(useUi.getState()).toMatchObject({
      sectionId: b.sections[0]!.id, selectedIds: [], ghosts: [], sectionSelected: false, tool: 'move', switching: false,
    });
    doc().undo();
    expect(current().id).toBe(b.id);
  });

  it('counts opening as use, without changing the page', async () => {
    await openPageById(b.id, 'B');
    expect(await names()).toEqual(['B', 'A']);
    expect((await openLastProject(storage)).project.id).toBe(b.id);
    await wait(DELAY + 20);
    expect((await storage.load(b.id))?.sections).toEqual(b.sections);
  });

  it.each([
    ['open', () => openPageById(b.id, 'B')],
    ['new', newPage],
    ['sample', openSample],
  ])('stays, says so and keeps the change when saving fails (%s)', async (_name, go) => {
    const save = storage.save;
    storage.save = () => Promise.reject(new Error('full'));
    rename('unsaved');
    expect(await go()).toBe(false);
    expect(current()).toMatchObject({ id: a.id, name: 'unsaved' });
    expect(useUi.getState().problem).toContain('Couldn’t save “unsaved”');
    expect(useUi.getState().switching).toBe(false);
    // Once saving works again, so does leaving.
    storage.save = save;
    expect(await openPageById(b.id, 'B')).toBe(true);
    expect((await storage.load(a.id))?.name).toBe('unsaved');
  });

  it('stays when the new page itself cannot be stored', async () => {
    storage.save = () => Promise.reject(new Error('full'));
    expect(await newPage()).toBe(false);
    expect(current().id).toBe(a.id);
    expect(useUi.getState().problem).toContain('Couldn’t create');
  });

  it('stays when a page cannot be read, and does not delete it', async () => {
    const load = storage.load;
    storage.load = (id) => (id === b.id ? Promise.reject(new Error('broken')) : load(id));
    expect(await openPageById(b.id, 'B')).toBe(false);
    expect(current().id).toBe(a.id);
    expect(useUi.getState().problem).toContain('Couldn’t open “B”');
    expect(await names()).toEqual(['A', 'B']);
  });

  it('creates a new page and a sample, keeping the others', async () => {
    rename('A edited');
    await newPage();
    expect(current().name).toBe('Untitled');
    await openSample();
    expect(await names()).toEqual(['Three Orange Balls', 'Untitled', 'A edited', 'B']);
  });

  it('runs one operation at a time', async () => {
    const results = await Promise.all([newPage(), newPage()]);
    expect(results).toEqual([true, false]);
    expect(await names()).toHaveLength(3);
  });
});

describe('deleting pages', () => {
  it('deletes another page and leaves the open one alone', async () => {
    rename('A edited');
    const project = current();
    expect(await deletePage(b.id, 'B')).toBe(true);
    expect(current()).toBe(project);
    await wait(DELAY + 20);
    expect(await names()).toEqual(['A edited']);
  });

  it('deletes the open page, opens the most recent other one, and the pending save does not bring it back', async () => {
    const c = { ...createProject('C'), updatedAt: 0 };
    await storage.save(c);
    rename('A edited'); // autosave is pending
    expect(await deletePage(a.id, 'A')).toBe(true);
    expect(current().id).toBe(b.id);
    await wait(DELAY + 30);
    expect(await names()).toEqual(['B', 'C']);
  });

  it('a save that is already running does not bring the page back', async () => {
    const save = storage.save;
    storage.save = async (p) => {
      await wait(40);
      return save(p);
    };
    rename('A edited');
    await wait(DELAY + 10);
    await deletePage(a.id, 'A');
    await wait(80);
    expect(await names()).toEqual(['B']);
  });

  it('starts a stored blank page when the last one is deleted', async () => {
    await deletePage(b.id, 'B');
    await deletePage(a.id, 'A');
    expect(current().name).toBe('Untitled');
    expect((await storage.list()).map((p) => p.id)).toEqual([current().id]);
  });

  it('keeps the page open, and saving, when deleting fails', async () => {
    storage.remove = () => Promise.reject(new Error('no'));
    rename('A edited');
    expect(await deletePage(a.id, 'A')).toBe(false);
    expect(current().id).toBe(a.id);
    expect(useUi.getState().problem).toContain('Couldn’t delete');
    await wait(DELAY + 20);
    expect((await storage.load(a.id))?.name).toBe('A edited');
  });

  it('skips a page that cannot be read, without deleting it', async () => {
    const c = { ...createProject('C'), updatedAt: 0 };
    await storage.save(c);
    const load = storage.load;
    storage.load = (id) => (id === b.id ? Promise.reject(new Error('broken')) : load(id));
    await deletePage(a.id, 'A');
    expect(current().id).toBe(c.id);
    expect(useUi.getState().problem).toContain('Couldn’t open “B”');
    expect(await names()).toEqual(['C', 'B']);
  });
});

describe('starting up', () => {
  it('opens the next page when the last one cannot be read, and reports it', async () => {
    const load = storage.load;
    storage.load = (id) => (id === a.id ? Promise.reject(new Error('broken')) : load(id));
    const opened = await openLastProject(storage);
    expect(opened).toMatchObject({ project: { id: b.id }, unreadable: ['A'], storageFailed: false });
    expect(await names()).toEqual(['B', 'A']);
  });

  it('still starts when storage does not work', async () => {
    const broken: ProjectStorage = {
      list: () => Promise.reject(new Error('x')), load: () => Promise.reject(new Error('x')),
      save: () => Promise.reject(new Error('x')), touch: () => Promise.reject(new Error('x')), remove: () => Promise.reject(new Error('x')),
    };
    expect(await openLastProject(broken)).toMatchObject({ project: { name: 'Untitled' }, storageFailed: true });
  });
});

it('formats when a page was last used', () => {
  const now = new Date(2026, 11, 22, 18, 0).getTime();
  // Newer Node versions put a narrow space before AM / PM.
  const when = (...at: [number, number, number, number, number]) => formatWhen(new Date(...at).getTime(), now).replace(/\s/g, ' ');
  expect(when(2026, 11, 22, 9, 5)).toBe('Today, 9:05 AM');
  expect(when(2026, 11, 21, 23, 59)).toBe('Yesterday, 11:59 PM');
  expect(when(2026, 11, 12, 9, 0)).toBe('Dec 12');
  expect(when(2025, 11, 12, 9, 0)).toBe('Dec 12, 2025');
});
