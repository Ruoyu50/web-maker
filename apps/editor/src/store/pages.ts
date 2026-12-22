import { createProject, type Project } from '@mg/schema';
import { createSampleProject } from '../sample/threeOrangeBalls';
import { loadMostRecent, type Autosave } from '../storage/autosave';
import { nextStamp } from '../storage/stamp';
import type { ProjectStorage, ProjectSummary } from '../storage/types';
import { useDocument } from './documentStore';
import { useUi } from './uiStore';

/*
 * Opening, creating and deleting pages. Autosave only knows the open page and runs a moment
 * after each change, so every way of leaving a page goes through `leaveFor`, which first makes
 * sure the open page is stored. If that fails, the page stays open.
 */

let storage: ProjectStorage;
let autosave: Autosave;
let resetScroll: () => void;

/** `scrollToTop` belongs to the canvas; it runs whenever another page is shown. */
export function initPages(s: ProjectStorage, a: Autosave, scrollToTop: () => void): void {
  storage = s;
  autosave = a;
  resetScroll = scrollToTop;
}

const problem = (text: string | null) => useUi.getState().set({ problem: text });
const openPage = () => useDocument.getState().project;
const label = (name: string | undefined) => `“${name || 'Untitled'}”`;

export function unreadableMessage(names: string[]): string {
  return `Couldn’t open ${names.map(label).join(', ')}. Nothing was deleted: you can still find it in Pages.`;
}

export const listPages = (): Promise<ProjectSummary[]> => storage.list();

/** Run one page operation at a time, with editing blocked until it is done. */
async function exclusive(run: () => Promise<boolean>): Promise<boolean> {
  if (useUi.getState().switching) return false;
  useUi.getState().set({ switching: true });
  problem(null);
  try {
    await finishEditing();
    return await run();
  } catch (err) {
    console.error('Page operation failed', err);
    problem('Something went wrong, so the current page stays open.');
    return false;
  } finally {
    useUi.getState().set({ switching: false });
  }
}

/** Commit what is still being typed (page name, a field, text on the page). */
async function finishEditing(): Promise<void> {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  useUi.getState().set({ editingTextId: null });
  // Let React close the text editor, which ends its gesture.
  await new Promise((resolve) => setTimeout(resolve));
  useDocument.getState().endGesture();
}

/** Store the open page, then make the next one ready with `enter`. False = stay. */
async function leaveFor(enter: () => Promise<unknown>, enterFailed: string): Promise<boolean> {
  do {
    if (!(await autosave.saveNow())) {
      problem(`Couldn’t save ${label(openPage()?.name)}, so it stays open. Your latest changes are only in this window.`);
      return false;
    }
    try {
      await enter();
    } catch (err) {
      console.error(enterFailed, err);
      problem(enterFailed);
      return false;
    }
    // Something changed the page while waiting: store that too before leaving.
  } while (!autosave.isSaved());
  return true;
}

/** Put a page on the canvas with a clean slate: undo history, selection, modes and scroll. */
function show(project: Project, stored: boolean): void {
  autosave.adopt(project, stored);
  useDocument.getState().load(project);
  useUi.getState().set({
    sectionId: project.sections[0]!.id,
    selectedIds: [],
    sectionSelected: false,
    hoveredId: null,
    editingTextId: null,
    poseEdit: false,
    tool: 'move',
    dragging: false,
    marquee: null,
    drawRect: null,
    guides: null,
    pagePanelOpen: false,
  });
  resetScroll();
}

export function openPageById(id: string, name: string): Promise<boolean> {
  if (id === openPage()?.id) return Promise.resolve(true);
  return exclusive(async () => {
    let next: Project | null;
    try {
      next = await storage.load(id);
    } catch (err) {
      console.error(`Could not read page "${name}"`, err);
      problem(unreadableMessage([name]));
      return false;
    }
    if (!next) {
      problem(`${label(name)} no longer exists. It may have been deleted in another tab.`);
      return false;
    }
    // Only the "last used" time changes; failing to note it is no reason to refuse the page.
    const touch = () => storage.touch(id, nextStamp()).catch((err) => console.error('Could not note the page as used', err));
    if (!(await leaveFor(touch, ''))) return false;
    show(next, true);
    return true;
  });
}

function startPage(create: () => Project, failed: string): Promise<boolean> {
  return exclusive(async () => {
    const next = { ...create(), createdAt: Date.now() };
    const store = () => {
      next.updatedAt = nextStamp();
      return storage.save(next);
    };
    if (!(await leaveFor(store, failed))) return false;
    show(next, true);
    return true;
  });
}

export const newPage = () => startPage(() => createProject('Untitled'), 'Couldn’t create a new page, so the current one stays open.');

/** Open the "Three Orange Balls" sample as a new page. */
export const openSample = () => startPage(() => createSampleProject(true), 'Couldn’t open the sample, so the current page stays open.');

/** Delete for good (the UI asks first). Deleting the open page opens the most recent other one. */
export function deletePage(id: string, name: string): Promise<boolean> {
  return exclusive(async () => {
    const failed = `Couldn’t delete ${label(name)}.`;
    if (id !== openPage()?.id) {
      try {
        await storage.remove(id);
        return true;
      } catch (err) {
        console.error(failed, err);
        problem(failed);
        return false;
      }
    }

    // A save that is pending or running must not bring the page back.
    await autosave.hold();
    try {
      let next: Project | null;
      let unreadable: string[];
      try {
        ({ project: next, unreadable } = await loadMostRecent(storage, id));
        await storage.remove(id);
      } catch (err) {
        console.error(failed, err);
        problem(failed);
        return false;
      }
      if (next) await storage.touch(next.id, nextStamp()).catch((err) => console.error('Could not note the page as used', err));
      show(next ?? createProject('Untitled'), next !== null);
      if (unreadable.length) problem(unreadableMessage(unreadable));
    } finally {
      autosave.release();
    }
    // A fresh blank page: store it right away (if that fails, the top bar says so).
    await autosave.saveNow();
    return true;
  });
}
