import {
  childrenOf,
  createEllipse,
  createImage,
  createRect,
  createSection,
  createText,
  isEffectivelyHidden,
  isEffectivelyLocked,
  topmostIds,
  type Asset,
  type Element,
  type Project,
  type Section,
} from '@mg/schema';
import type { Draft } from 'immer';
import { alignElements, distributeElements, type AlignOp } from '../model/align';
import { copyElements, pasteElements, type ClipboardPayload } from '../model/clipboard';
import type { Rect } from '../model/geometry';
import { byId, deleteElements, findSection } from '../model/sectionOps';
import { groupElements, moveInTree, reorderZ, ungroupElements, type DropPosition, type ZOrderOp } from '../model/structure';
import { moveElements } from '../model/transform';
import { useDocument } from './documentStore';
import { currentSection } from './selectors';
import { useUi } from './uiStore';

/*
 * High-level editor commands. Each one reads the UI state (current section, selection),
 * applies a model operation as one undoable commit, and updates the selection.
 */

const PASTE_OFFSET = 20;
let clipboard: ClipboardPayload | null = null;

function ctx() {
  const project = useDocument.getState().project;
  const ui = useUi.getState();
  const section = currentSection(project, ui.sectionId);
  return { project, section, selected: ui.selectedIds };
}

/** Commit a change to the current section. */
export function editSection(fn: (section: Draft<Section>) => void): void {
  const { section } = ctx();
  if (!section) return;
  useDocument.getState().commit((p) => fn(findSection(p, section.id)));
}

/** Like editSection but part of the current gesture (drag/scrub) if one is active. */
export function editSectionGesture(fn: (section: Draft<Section>) => void): void {
  const { section } = ctx();
  if (!section) return;
  useDocument.getState().updateGesture((p) => fn(findSection(p, section.id)));
}

// ---------- selection ----------

/** Selectable siblings in the selection's scope (the parent of the current selection). */
export function selectAll(): void {
  const { section, selected } = ctx();
  if (!section) return;
  const first = section.elements.find((e) => e.id === selected[0]);
  const scope = first?.parentId ?? null;
  const ids = childrenOf(section, scope)
    .filter((e) => !isEffectivelyLocked(section, e) && !isEffectivelyHidden(section, e))
    .map((e) => e.id);
  useUi.getState().select(ids);
}

export function selectParent(): void {
  const { section, selected } = ctx();
  if (!section) return;
  const map = byId(section);
  const parents = [...new Set(selected.map((id) => map.get(id)?.parentId).filter((p): p is string => !!p))];
  useUi.getState().select(parents);
}

export function selectChildren(): void {
  const { section, selected } = ctx();
  if (!section) return;
  const kids = selected.flatMap((id) => childrenOf(section, id).map((c) => c.id));
  if (kids.length) useUi.getState().select(kids);
}

// ---------- create ----------

export type ShapeKind = 'rect' | 'ellipse' | 'text';

export function addElement(kind: ShapeKind, rect?: Rect): Element | null {
  const { section } = ctx();
  if (!section) return null;
  const size = kind === 'text' ? { width: 400, height: 80 } : { width: 200, height: 200 };
  const r = rect ?? {
    x: (section.stage.width - size.width) / 2,
    y: (section.stage.height - size.height) / 2,
    ...size,
  };
  const factory = { rect: createRect, ellipse: createEllipse, text: createText }[kind];
  const el = factory({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) });
  editSection((s) => {
    s.elements.push(el);
  });
  useUi.getState().set({ selectedIds: [el.id], tool: 'move' });
  return el;
}

/** Add image elements for already-compressed assets, centered at `at` (stage coords). */
export function addImages(assets: Asset[], at?: { x: number; y: number }): void {
  const { section } = ctx();
  if (!section || assets.length === 0) return;
  const created: Element[] = [];
  assets.forEach((asset, i) => {
    // Fit large images to 60% of the stage.
    const scale = Math.min(1, (section.stage.width * 0.6) / asset.width, (section.stage.height * 0.6) / asset.height);
    const width = Math.round(asset.width * scale);
    const height = Math.round(asset.height * scale);
    const cx = at?.x ?? section.stage.width / 2;
    const cy = at?.y ?? section.stage.height / 2;
    created.push(createImage(asset, { x: Math.round(cx - width / 2) + i * PASTE_OFFSET, y: Math.round(cy - height / 2) + i * PASTE_OFFSET, width, height }));
  });
  useDocument.getState().commit((p) => {
    p.assets.push(...assets);
    findSection(p, section.id).elements.push(...created);
  });
  useUi.getState().set({ selectedIds: created.map((e) => e.id), tool: 'move' });
}

// ---------- edit selection ----------

export function deleteSelection(): void {
  const { selected } = ctx();
  if (selected.length === 0) return;
  editSection((s) => deleteElements(s, selected));
  useUi.getState().select([]);
}

export function nudge(dx: number, dy: number): void {
  const { section, selected } = ctx();
  if (!section || selected.length === 0) return;
  const movable = selected.filter((id) => {
    const el = section.elements.find((e) => e.id === id);
    return el && !isEffectivelyLocked(section, el);
  });
  editSection((s) => moveElements(s, movable, dx, dy));
}

export function copySelection(): void {
  const { project, section, selected } = ctx();
  if (!project || !section) return;
  clipboard = copyElements(project, section, selected) ?? clipboard;
}

export function cutSelection(): void {
  copySelection();
  deleteSelection();
}

export function paste(payload: ClipboardPayload | null = clipboard, offset = PASTE_OFFSET): void {
  const { section } = ctx();
  if (!section || !payload) return;
  let roots: string[] = [];
  useDocument.getState().commit((p) => {
    roots = pasteElements(p, findSection(p, section.id), payload, { dx: offset, dy: offset });
  });
  useUi.getState().select(roots);
  // Paste again cascades further.
  if (payload === clipboard) {
    clipboard = { ...payload, elements: payload.elements.map((e) => ({ ...e, x: e.x + offset, y: e.y + offset })) };
  }
}

export function duplicateSelection(): void {
  const { project, section, selected } = ctx();
  if (!project || !section) return;
  const payload = copyElements(project, section, selected);
  paste(payload);
}

export function groupSelection(): void {
  const { selected } = ctx();
  if (selected.length === 0) return;
  let groupId: string | null = null;
  editSection((s) => {
    groupId = groupElements(s, selected);
  });
  if (groupId) useUi.getState().select([groupId]);
}

export function ungroupSelection(): void {
  const { section, selected } = ctx();
  if (!section) return;
  if (!selected.some((id) => section.elements.find((e) => e.id === id)?.type === 'group')) return;
  let released: string[] = [];
  editSection((s) => {
    released = ungroupElements(s, selected);
  });
  const keep = selected.filter((id) => section.elements.find((e) => e.id === id)?.type !== 'group');
  useUi.getState().select([...keep, ...released]);
}

/** Toggle lock/hide: if any selected item is unlocked, lock all; otherwise unlock all. */
export function toggleFlag(flag: 'locked' | 'hidden', ids?: string[]): void {
  const { section, selected } = ctx();
  const target = ids ?? selected;
  if (!section || target.length === 0) return;
  const els = section.elements.filter((e) => target.includes(e.id));
  const value = els.some((e) => !e[flag]);
  editSection((s) => {
    for (const e of s.elements) if (target.includes(e.id)) e[flag] = value;
  });
  if (value && !ids) useUi.getState().select([]);
}

export function zOrder(op: ZOrderOp): void {
  const { selected } = ctx();
  if (selected.length) editSection((s) => reorderZ(s, selected, op));
}

export function align(op: AlignOp): void {
  const { selected } = ctx();
  if (selected.length) editSection((s) => alignElements(s, selected, op));
}

export function distribute(axis: 'horizontal' | 'vertical'): void {
  const { section, selected } = ctx();
  if (section && topmostIds(section, selected).length >= 3) editSection((s) => distributeElements(s, selected, axis));
}

export function dropInTree(ids: string[], targetId: string, position: DropPosition): void {
  editSection((s) => {
    moveInTree(s, ids, targetId, position);
  });
}

export function renameElement(id: string, name: string): void {
  editSection((s) => {
    const el = s.elements.find((e) => e.id === id);
    if (el && name.trim()) el.name = name.trim();
  });
}

// ---------- sections ----------

export function addSection(): void {
  const { project } = ctx();
  if (!project) return;
  const section = createSection(`Section ${project.sections.length + 1}`);
  useDocument.getState().commit((p) => {
    p.sections.push(section);
  });
  useUi.getState().set({ sectionId: section.id, selectedIds: [] });
}

export function deleteSection(id: string): void {
  const { project } = ctx();
  if (!project || project.sections.length <= 1) return;
  const index = project.sections.findIndex((s) => s.id === id);
  useDocument.getState().commit((p) => {
    p.sections = p.sections.filter((s) => s.id !== id);
  });
  const next = project.sections[index + 1] ?? project.sections[index - 1];
  useUi.getState().set({ sectionId: next?.id ?? null, selectedIds: [] });
}

export function moveSection(id: string, delta: -1 | 1): void {
  useDocument.getState().commit((p) => {
    const i = p.sections.findIndex((s) => s.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= p.sections.length) return;
    [p.sections[i], p.sections[j]] = [p.sections[j]!, p.sections[i]!];
  });
}

/** Change a section's own properties. `live` joins the current gesture. */
export function updateSection(id: string, fn: (s: Draft<Section>) => void, live = false): void {
  const recipe = (p: Draft<Project>) => {
    const s = p.sections.find((x) => x.id === id);
    if (s) fn(s);
  };
  if (live) useDocument.getState().updateGesture(recipe);
  else useDocument.getState().commit(recipe);
}

export function selectSection(id: string): void {
  useUi.getState().set({ sectionId: id, selectedIds: [], editingTextId: null });
}

export function undo(): void {
  useDocument.getState().undo();
}
export function redo(): void {
  useDocument.getState().redo();
}
