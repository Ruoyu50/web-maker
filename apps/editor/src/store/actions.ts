import {
  createEllipse,
  createImage,
  createRect,
  createSection,
  createText,
  defaultFeel,
  MAX_PIN,
  OVERSHOOT_EASES,
  pageMap,
  PAGE_WIDTH,
  SCREEN_HEIGHT,
  type Asset,
  type Element,
  type FeelName,
  type Pose,
  type Project,
  type Section,
} from '@mg/schema';
import type { Draft } from 'immer';
import { defaultFadeOut, defaultMove, MIN_RANGE, setRange } from '../model/behavior';
import { copyElements, pasteElements, type ClipboardPayload } from '../model/clipboard';
import type { Rect } from '../model/geometry';
import { deleteElements, findSection, reorderZ, transferElements, type ZOrderOp } from '../model/sectionOps';
import { moveElements } from '../model/transform';
import { createSampleProject } from '../sample/threeOrangeBalls';
import { useDocument } from './documentStore';
import { currentSection } from './selectors';
import { useUi } from './uiStore';

/*
 * High-level editor commands. Each one reads the UI state (current section, selection),
 * applies a model operation as one undoable commit, and updates the selection.
 */

const PASTE_OFFSET = 20;
let clipboard: ClipboardPayload | null = null;

/** Where to put new things: a section and a point in its stage. */
export interface Placement {
  sectionId: string;
  x: number;
  y: number;
}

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

export function selectAll(): void {
  const { section } = ctx();
  if (section) useUi.getState().select(section.elements.map((e) => e.id));
}

export function selectSection(id: string): void {
  useUi.getState().set({ sectionId: id, sectionSelected: true, selectedIds: [], editingTextId: null });
}

export function clearSelection(): void {
  useUi.getState().set({ selectedIds: [], sectionSelected: false, editingTextId: null, poseEdit: false });
}

// ---------- create ----------

export type ShapeKind = 'rect' | 'ellipse' | 'text';

const DEFAULT_SIZE: Record<ShapeKind, { width: number; height: number }> = {
  rect: { width: 240, height: 240 },
  ellipse: { width: 200, height: 200 },
  text: { width: 560, height: 80 },
};

/** Add a shape to a section; without a rect it is centered on the first screen. */
export function addElement(kind: ShapeKind, sectionId?: string, rect?: Rect): Element | null {
  const { project, section } = ctx();
  const target = project?.sections.find((s) => s.id === sectionId) ?? section;
  if (!target) return null;
  const size = DEFAULT_SIZE[kind];
  const r = rect ?? { x: (PAGE_WIDTH - size.width) / 2, y: (SCREEN_HEIGHT - size.height) / 2, ...size };
  const box = { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
  const el = kind === 'rect' ? createRect(box) : kind === 'ellipse' ? createEllipse(box) : createText(box);
  useDocument.getState().commit((p) => {
    findSection(p, target.id).elements.push(el);
  });
  useUi.getState().set({ sectionId: target.id, selectedIds: [el.id], sectionSelected: false, tool: 'move' });
  return el;
}

/** Add image elements for already-compressed assets, centered at `at`. */
export function addImages(assets: Asset[], at?: Placement): void {
  const { section } = ctx();
  const sectionId = at?.sectionId ?? section?.id;
  if (!sectionId || assets.length === 0) return;
  const created = assets.map((asset, i) => {
    // Fit large images to 60% of a screen.
    const scale = Math.min(1, (PAGE_WIDTH * 0.6) / asset.width, (SCREEN_HEIGHT * 0.6) / asset.height);
    const width = Math.round(asset.width * scale);
    const height = Math.round(asset.height * scale);
    const cx = at?.x ?? PAGE_WIDTH / 2;
    const cy = at?.y ?? SCREEN_HEIGHT / 2;
    return createImage(asset, {
      x: Math.round(cx - width / 2) + i * PASTE_OFFSET,
      y: Math.round(cy - height / 2) + i * PASTE_OFFSET,
      width,
      height,
    });
  });
  useDocument.getState().commit((p) => {
    p.assets.push(...assets);
    findSection(p, sectionId).elements.push(...created);
  });
  useUi.getState().select(
    created.map((e) => e.id),
    sectionId,
  );
  useUi.getState().set({ tool: 'move' });
}

// ---------- edit selection ----------

export function deleteSelection(): void {
  const { selected, section, project } = ctx();
  const ui = useUi.getState();
  if (selected.length === 0) {
    if (ui.sectionSelected && section && project && project.sections.length > 1) deleteSection(section.id);
    return;
  }
  editSection((s) => deleteElements(s, selected));
  useUi.getState().select([]);
}

export function nudge(dx: number, dy: number): void {
  const { selected } = ctx();
  if (selected.length) editSection((s) => moveElements(s, selected, dx, dy));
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
  let ids: string[] = [];
  useDocument.getState().commit((p) => {
    ids = pasteElements(p, findSection(p, section.id), payload, { dx: offset, dy: offset });
  });
  useUi.getState().select(ids);
  // Paste again cascades further.
  if (payload === clipboard) {
    clipboard = { ...payload, elements: payload.elements.map((e) => ({ ...e, x: e.x + offset, y: e.y + offset })) };
  }
}

export function duplicateSelection(): void {
  const { project, section, selected } = ctx();
  if (!project || !section) return;
  paste(copyElements(project, section, selected));
}

export function zOrder(op: ZOrderOp): void {
  const { selected } = ctx();
  if (selected.length) editSection((s) => reorderZ(s, selected, op));
}

/** Change each selected element. `live` joins the current gesture (scrub, color drag). */
export function editSelected(apply: (el: Draft<Element>) => void, live = false): void {
  const { selected } = ctx();
  const fn = (s: Draft<Section>) => {
    for (const el of s.elements) if (selected.includes(el.id)) apply(el);
  };
  if (live) editSectionGesture(fn);
  else editSection(fn);
}

/**
 * Move elements into another section (dropped there), shifting y by `dy` stage px.
 * Applied on top of the current state, so inside a drag it keeps the drag's offset.
 */
export function moveToSection(ids: string[], fromId: string, toId: string, dy: number): void {
  useDocument.getState().commit((p) => {
    transferElements(findSection(p, fromId), findSection(p, toId), ids, dy);
  });
}

// ---------- sections ----------

/** Add a section after the current one. */
export function addSection(): Section | null {
  const { project, section } = ctx();
  if (!project) return null;
  const created = createSection(`Section ${project.sections.length + 1}`, {
    background: section?.background ?? project.palette[0],
  });
  useDocument.getState().commit((p) => {
    const i = p.sections.findIndex((s) => s.id === section?.id);
    p.sections.splice(i < 0 ? p.sections.length : i + 1, 0, created);
  });
  selectSection(created.id);
  return created;
}

export function deleteSection(id: string): void {
  const { project } = ctx();
  if (!project || project.sections.length <= 1) return;
  const index = project.sections.findIndex((s) => s.id === id);
  useDocument.getState().commit((p) => {
    p.sections = p.sections.filter((s) => s.id !== id);
  });
  const next = project.sections[index + 1] ?? project.sections[index - 1];
  useUi.getState().set({ sectionId: next?.id ?? null, selectedIds: [], sectionSelected: false });
}

export function moveSection(id: string, delta: -1 | 1): void {
  useDocument.getState().commit((p) => {
    const i = p.sections.findIndex((s) => s.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= p.sections.length) return;
    [p.sections[i], p.sections[j]] = [p.sections[j]!, p.sections[i]!];
  });
}

/** Put a section at another place in the page (dragging its name on the ruler). One undo step. */
export function reorderSection(id: string, toIndex: number): void {
  useDocument.getState().commit((p) => {
    const from = p.sections.findIndex((s) => s.id === id);
    const to = Math.max(0, Math.min(p.sections.length - 1, toIndex));
    if (from < 0 || from === to) return;
    const [moved] = p.sections.splice(from, 1);
    p.sections.splice(to, 0, moved!);
  });
}

/** Open the "Three Orange Balls" sample as a new project (the current one stays saved). */
export function openSample(): Project {
  const project = createSampleProject(true);
  useDocument.getState().load(project);
  useUi.getState().set({
    sectionId: project.sections[0]!.id,
    selectedIds: [],
    sectionSelected: false,
    editingTextId: null,
    poseEdit: false,
    tool: 'move',
  });
  return project;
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

/** Change page-wide settings (palette, type). */
export function updateProject(fn: (p: Draft<Project>) => void, live = false): void {
  if (live) useDocument.getState().updateGesture(fn);
  else useDocument.getState().commit(fn);
}

// ---------- scroll behaviors ----------

/** Pin a section for `pin` screens (0 = unpin). A pinned section's stage is one screen tall. */
export function setPin(id: string, pin: number | ((old: number) => number), live = false): void {
  updateSection(
    id,
    (s) => {
      const next = typeof pin === 'function' ? pin(s.pin) : pin;
      s.pin = Math.max(0, Math.min(MAX_PIN, Math.round(next * 2) / 2));
      if (s.pin > 0) s.height = 1;
      // Moves that ran over the whole old pinned stretch follow its new length.
      for (const el of s.elements) {
        if (el.move && s.pin > 0 && el.move.to > s.pin) el.move.to = Math.max(el.move.from + MIN_RANGE, s.pin);
      }
    },
    live,
  );
}

/** Where the current section starts on the page, in screens. */
function currentSectionStart(): number {
  const { project, section } = ctx();
  if (!project || !section) return 0;
  return pageMap(project.sections).starts[project.sections.indexOf(section)] ?? 0;
}

/**
 * Turn "Move while scrolling" on (with a default start pose and range) or off. A move can't
 * overshoot, so a Bouncy (or overshooting custom) feel becomes Smooth.
 */
export function setMoving(on: boolean): void {
  const { project, section } = ctx();
  if (!project || !section) return;
  const start = currentSectionStart();
  editSelected((el) => {
    if (!on) {
      el.move = null;
      return;
    }
    if (!el.move) el.move = defaultMove(el, section, start);
    if (OVERSHOOT_EASES.includes(el.feel.ease)) el.feel = defaultFeel('smooth');
  });
  // Turning it on goes straight to setting the start pose.
  useUi.getState().set({ poseEdit: on });
}

/** "Fade out after": on (at a sensible point) or off. */
export function setFadingOut(on: boolean): void {
  const { section } = ctx();
  if (!section) return;
  const start = currentSectionStart();
  editSelected((el) => {
    if (!on) el.appear.fadeOut = null;
    else if (el.appear.fadeOut === null) el.appear.fadeOut = defaultFadeOut(el, section, start);
  });
}

/** Edit the start pose of the selected moving elements. */
export function editStartPose(apply: (pose: Draft<Pose>, el: Draft<Element>) => void, live = false): void {
  editSelected((el) => {
    if (el.move) apply(el.move.start, el);
  }, live);
}

/** Change one element's scroll range (the ruler's bar and handles). Always part of a gesture. */
export function setMoveRange(sectionId: string, id: string, from: number, to: number, edge: 'from' | 'to' | 'both'): void {
  const project = useDocument.getState().project;
  const index = project?.sections.findIndex((s) => s.id === sectionId) ?? -1;
  if (!project || index < 0) return;
  const minFrom = -(pageMap(project.sections).starts[index] ?? 0);
  useDocument.getState().updateGesture((p) => {
    const s = findSection(p, sectionId);
    const el = s.elements.find((e) => e.id === id);
    if (el?.move) setRange(el.move, s, from, to, edge, minFrom);
  });
}

export function setFeel(name: FeelName): void {
  editSelected((el) => {
    el.feel = defaultFeel(name);
  });
}

/** Hand-edit duration or ease: the feel becomes "custom". */
export function editFeel(apply: (feel: Draft<Element['feel']>) => void, live = false): void {
  editSelected((el) => {
    apply(el.feel);
    el.feel.preset = 'custom';
  }, live);
}

export function undo(): void {
  useDocument.getState().undo();
}
export function redo(): void {
  useDocument.getState().redo();
}
