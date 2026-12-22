import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createProject, createRect } from '@mg/schema';
import { createDexieStorage } from '../src/storage/dexieStorage';
import { createMemoryStorage } from '../src/storage/memoryStorage';
import { openLastProject, startAutosave } from '../src/storage/autosave';
import { useDocument } from '../src/store/documentStore';
import { useUi } from '../src/store/uiStore';

describe.each([
  ['dexie', () => createDexieStorage(`test-${Math.random()}`)],
  ['memory', () => createMemoryStorage()],
])('%s storage', (_name, make) => {
  it('saves, lists newest first, loads and removes', async () => {
    const storage = make();
    const a = { ...createProject('A'), updatedAt: 1 };
    const b = { ...createProject('B'), updatedAt: 2 };
    a.sections[0]!.elements.push(createRect());
    await storage.save(a);
    await storage.save(b);
    expect((await storage.list()).map((p) => p.name)).toEqual(['B', 'A']);
    expect(await storage.load(a.id)).toEqual(a);
    // Using a page moves it to the top and leaves its content alone.
    await storage.touch(a.id, 3);
    expect((await storage.list()).map((p) => [p.name, p.updatedAt])).toEqual([['A', 3], ['B', 2]]);
    expect((await storage.load(a.id))?.sections).toEqual(a.sections);
    await storage.remove(a.id);
    expect(await storage.load(a.id)).toBeNull();
  });
});

describe('autosave', () => {
  afterEach(() => vi.useRealTimers());

  it('opens the last project or creates one', async () => {
    const storage = createMemoryStorage();
    const { project: first } = await openLastProject(storage);
    expect((await storage.list())).toHaveLength(1);
    expect((await openLastProject(storage)).project.id).toBe(first.id);
  });

  it('saves after changes, debounced, and waits for gestures to end', async () => {
    vi.useFakeTimers();
    const storage = createMemoryStorage();
    const project = createProject('P');
    useDocument.getState().load(project);
    const autosave = startAutosave(storage, 100);

    useDocument.getState().commit((p) => {
      p.name = 'changed';
    });
    await vi.advanceTimersByTimeAsync(150);
    expect((await storage.load(project.id))?.name).toBe('changed');
    expect(useUi.getState().saveStatus).toBe('saved');

    useDocument.getState().beginGesture();
    useDocument.getState().updateGesture((p) => {
      p.name = 'dragging';
    });
    await vi.advanceTimersByTimeAsync(150);
    expect((await storage.load(project.id))?.name).toBe('changed');
    useDocument.getState().endGesture();
    await vi.advanceTimersByTimeAsync(150);
    expect((await storage.load(project.id))?.name).toBe('dragging');
    autosave.stop();
  });
});
