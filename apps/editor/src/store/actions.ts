import {
  createEllipse,
  createImage,
  createRect,
  createSection,
  createText,
  defaultFeel,
  OVERSHOOT_EASES,
  PHASES,
  pageMap,
  PAGE_WIDTH,
  SCREEN_HEIGHT,
  type Asset,
  type Element,
  type FeelName,
  type Phase,
  type Pose,
  type Project,
  type Section,
} from '@mg/schema';
import type { Draft } from 'immer';
import { addMove, defaultFadeOut, setPinLength, setRange, shiftRanges, snapRange, togglePin, type Edge } from '../model/behavior';
import { copyElements, pasteElements, type ClipboardPayload } from '../model/clipboard';
import type { Rect } from '../model/geometry';
import { deleteElements, findSection, reorderZ, transferElements, type ZOrderOp } from '../model/sectionOps';
import { moveParts, type Part } from '../model/transform';
import { useDocument } from './documentStore';
import { currentSection, ownerIds, selectedGhosts, selectedParts } from './selectors';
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
  return { project, section, selected: ui.selectedIds, ghosts: selectedGhosts(section, ui.ghosts), owners: ownerIds(ui) };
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

/** Select places of elements in one section: the elements themselves and Enter / Leave ghosts. */
export function selectParts(sectionId: string, parts: readonly Part[]): void {
  useUi.getState().select(
    parts.filter((p) => p.phase === 'home').map((p) => p.id),
    sectionId,
    parts.flatMap(({ id, phase }) => (phase === 'home' ? [] : [{ id, phase }])),
  );
}

/** From ghosts back to the elements: the ones also selected, else the ghosts' own. */
export function leaveGhosts(): void {
  const ui = useUi.getState();
  ui.select(ui.selectedIds.length ? ui.selectedIds : ownerIds(ui));
}

export function clearSelection(): void {
  useUi.getState().set({ selectedIds: [], sectionSelected: false, editingTextId: null });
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

/** Delete the selected elements; for a selected ghost, only that Enter or Leave goes. */
export function deleteSelection(): void {
  const { selected, section, project, ghosts, owners } = ctx();
  if (selected.length === 0 && ghosts.length === 0) {
    if (useUi.getState().sectionSelected && section && project && project.sections.length > 1) deleteSection(section.id);
    return;
  }
  editSection((s) => {
    for (const { el, phase } of ghosts) s.elements.find((e) => e.id === el.id)![phase] = null;
    deleteElements(s, selected);
  });
  useUi.getState().select(selected.length ? [] : owners);
}

/** Move whatever is selected a little. */
export function nudge(dx: number, dy: number): void {
  const { section } = ctx();
  const parts = section ? selectedParts(section) : [];
  if (parts.length) editSection((s) => moveParts(s, parts, dx, dy));
}

export function copySelection(): void {
  const { project, section, owners } = ctx();
  if (!project || !section) return;
  clipboard = copyElements(project, section, owners) ?? clipboard;
}

export function cutSelection(): void {
  copySelection();
  const { owners } = ctx();
  useUi.getState().select(owners);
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
  const { project, section, owners } = ctx();
  if (!project || !section) return;
  paste(copyElements(project, section, owners));
}

export function zOrder(op: ZOrderOp): void {
  const { owners } = ctx();
  if (owners.length) editSection((s) => reorderZ(s, owners, op));
}

/** Start typing in a text element (double-click). */
export function editText(id: string | null): void {
  const owner = useDocument.getState().project?.sections.find((s) => s.elements.some((el) => el.id === id && el.type === 'text'));
  if (owner && id) useUi.getState().set({ sectionId: owner.id, selectedIds: [id], editingTextId: id });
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
 * Applied on top of the current state, so inside a drag it keeps the drag's offset. Their Enter
 * and Leave poses come along: `before` has them as they were before the drag.
 */
export function moveToSection(ids: string[], fromId: string, toId: string, dy: number, before: Section): void {
  useDocument.getState().commit((p) => {
    const from = findSection(p, fromId);
    for (const old of before.elements) {
      const el = ids.includes(old.id) && from.elements.find((e) => e.id === old.id);
      if (!el) continue;
      for (const phase of PHASES) {
        const pose = old[phase]?.pose;
        if (pose && el[phase]) Object.assign(el[phase]!.pose, { dx: pose.dx, dy: pose.dy });
      }
    }
    transferElements(from, findSection(p, toId), ids, dy);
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

/** How long a pinned section stays pinned. */
export function setPin(id: string, pin: (old: number) => number, live = false): void {
  updateSection(id, (s) => setPinLength(s, pin(s.pin)), live);
}

/** Pin a section, or stop pinning it; either way it goes back to how it was then. One undo step. */
export function switchPin(id: string): void {
  const { project } = ctx();
  const index = project?.sections.findIndex((s) => s.id === id) ?? -1;
  if (!project || index < 0) return;
  const start = pageMap(project.sections).starts[index]!;
  updateSection(id, (s) => togglePin(s, start));
}

/** Where the current section starts on the page, in screens. */
function currentSectionStart(): number {
  const { project, section } = ctx();
  if (!project || !section) return 0;
  return pageMap(project.sections).starts[project.sections.indexOf(section)] ?? 0;
}

/**
 * Turn Enter or Leave on (with a default pose and range) or off. A move can't overshoot, so a
 * Bouncy (or overshooting custom) feel becomes Smooth.
 */
export function setMoving(phase: Phase, on: boolean): void {
  const { section } = ctx();
  if (!section) return;
  const start = currentSectionStart();
  editSelected((el) => {
    if (!on) {
      el[phase] = null;
      return;
    }
    addMove(el, phase, section, start);
    if (OVERSHOOT_EASES.includes(el.feel.ease)) el.feel = defaultFeel('smooth');
  });
  if (!on) useUi.getState().set({ ghosts: useUi.getState().ghosts.filter((g) => g.phase !== phase || !useUi.getState().selectedIds.includes(g.id)) });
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

/** Edit how the selected ghosts look. */
export function editPose(apply: (pose: Draft<Pose>, el: Draft<Element>, phase: Phase) => void, live = false): void {
  const { ghosts } = ctx();
  const fn = (s: Draft<Section>) => {
    for (const { el, phase } of ghosts) {
      const target = s.elements.find((e) => e.id === el.id);
      const move = target?.[phase];
      if (!target || !move) continue;
      const { dx, dy } = move.pose;
      apply(move.pose, target, phase);
      if (move.pose.dx !== dx || move.pose.dy !== dy) move.clearWindow = true;
    }
  };
  if (live) editSectionGesture(fn);
  else editSection(fn);
}

/** Type or scrub when the selected elements enter or leave. */
export function editMoveTime(phase: Phase, edge: 'from' | 'to', change: (old: number) => number, live = false): void {
  const minFrom = -currentSectionStart();
  editSelected((el) => {
    const move = el[phase];
    if (!move) return;
    const v = Math.round(change(move[edge]) * 10) / 10;
    setRange(el, phase, v, v, edge, minFrom);
  }, live);
}

/**
 * Drag on the ruler: one end of a move, a whole move, or ('all') Enter and Leave together, by
 * `delta` screens. Always part of a gesture.
 */
export function dragMoveTime(sectionId: string, id: string, phase: Phase, edge: Edge | 'all', delta: number): void {
  const project = useDocument.getState().project;
  const index = project?.sections.findIndex((s) => s.id === sectionId) ?? -1;
  if (!project || index < 0) return;
  const minFrom = -(pageMap(project.sections).starts[index] ?? 0);
  useDocument.getState().updateGesture((p) => {
    const s = findSection(p, sectionId);
    const el = s.elements.find((e) => e.id === id);
    const move = el?.[phase];
    if (!el || !move) return;
    const from = snapRange(move.from + delta, s);
    if (edge === 'all') shiftRanges(el, from - move.from, minFrom);
    else setRange(el, phase, from, snapRange(move.to + delta, s), edge, minFrom);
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
