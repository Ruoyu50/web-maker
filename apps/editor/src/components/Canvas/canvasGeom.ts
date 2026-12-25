import { flushSync } from 'react-dom';
import { PAGE_WIDTH, pageMap, type Element, type Phase } from '@mg/schema';
import { ELEMENT_ID_ATTR, SECTION_ID_ATTR, type PageView } from '@mg/engine';
import { PASTEBOARD, posedBox } from '../../model/behavior';
import { center, type Point, type Rect } from '../../model/geometry';
import type { Placement } from '../../store/actions';
import { useDocument } from '../../store/documentStore';
import { ownerIds } from '../../store/selectors';
import { useUi, type Mode } from '../../store/uiStore';

/*
 * Mapping between the screen and the page. The page is rendered by the engine inside a
 * scroller; each section's stage is scaled by `view.layout.scale`. "Surface" coordinates are
 * relative to the canvas box (the non-scrolling parent the overlay is drawn in).
 *
 * In Edit the page is drawn smaller, with empty space (the pasteboard) around it, so things can
 * be placed outside it. Preview fills the canvas.
 */

let view: PageView | null = null;
let scroller: HTMLElement | null = null;
let surface: HTMLElement | null = null;

export function registerCanvas(v: PageView | null, sc: HTMLElement | null, surf: HTMLElement | null): void {
  view = v;
  scroller = sc;
  surface = surf;
}

export const getView = () => view;
export const getScroller = () => scroller;

/** Size the page to the canvas, for the current mode. */
export function fitPage(): void {
  if (!view || !scroller) return;
  view.setViewport(scroller.clientWidth, scroller.clientHeight, useUi.getState().mode === 'edit' ? PASTEBOARD : undefined);
}

/** Client position and scale of a section's stage origin. */
export function stageFrame(sectionId: string): { left: number; top: number; scale: number } | null {
  const stage = view?.stageNode(sectionId);
  if (!stage || !view) return null;
  const r = stage.getBoundingClientRect();
  return { left: r.left, top: r.top, scale: view.layout.scale };
}

export function clientToStage(sectionId: string, clientX: number, clientY: number): Point {
  const f = stageFrame(sectionId);
  if (!f) return { x: 0, y: 0 };
  return { x: (clientX - f.left) / f.scale, y: (clientY - f.top) / f.scale };
}

function surfaceOrigin(): Point {
  const r = surface?.getBoundingClientRect();
  return { x: r?.left ?? 0, y: r?.top ?? 0 };
}

/** A stage rect in surface pixels. */
export function stageRectToSurface(sectionId: string, rect: Rect): Rect | null {
  const f = stageFrame(sectionId);
  if (!f) return null;
  const o = surfaceOrigin();
  return {
    x: f.left - o.x + rect.x * f.scale,
    y: f.top - o.y + rect.y * f.scale,
    width: rect.width * f.scale,
    height: rect.height * f.scale,
  };
}

/** A section's visible band (full width) in surface pixels. */
export function sectionRectOnSurface(sectionId: string): Rect | null {
  const node = view?.sectionNode(sectionId);
  if (!node) return null;
  const r = node.getBoundingClientRect();
  const o = surfaceOrigin();
  return { x: r.left - o.x, y: r.top - o.y, width: r.width, height: r.height };
}

export function surfaceSize(): { width: number; height: number } {
  return { width: surface?.clientWidth ?? 0, height: surface?.clientHeight ?? 0 };
}

/** The section band under a client point (by geometry, so dragged elements don't get in the way). */
export function sectionAt(clientX: number, clientY: number): string | null {
  if (!view || !scroller) return null;
  const bounds = scroller.getBoundingClientRect();
  if (clientX < bounds.left || clientX > bounds.right || clientY < bounds.top || clientY > bounds.bottom) return null;
  for (const node of view.root.children) {
    const r = node.getBoundingClientRect();
    if (clientY >= r.top && clientY < r.bottom) return node.getAttribute(SECTION_ID_ATTR);
  }
  return null;
}

/** For a point above or below the page: its first or last section. */
export function nearestSection(clientY: number): string {
  const { sections } = useDocument.getState().project!;
  const top = view?.root.children[0]?.getBoundingClientRect().top ?? 0;
  return (clientY < top ? sections[0]! : sections[sections.length - 1]!).id;
}

/** How far a dot stays from the edge of the canvas. */
const DOT_INSET = 10;

/**
 * Where the dot for an element's Enter or Leave is, in surface pixels: the middle of its ghost, or as
 * near to it as can be scrolled into view.
 */
export function dotPlace(sectionId: string, el: Element, phase: Phase): Point | null {
  const box = stageRectToSurface(sectionId, posedBox(el, phase));
  if (!box || !scroller) return null;
  const c = center(box);
  const clamp = (v: number, from: number, to: number) => Math.min(Math.max(v, from + DOT_INSET), to - DOT_INSET);
  return {
    x: clamp(c.x, 0, scroller.clientWidth),
    y: clamp(c.y, -scroller.scrollTop, scroller.scrollHeight - scroller.scrollTop),
  };
}

/** The same dot as a small rect in the section's stage. */
export function dotOnStage(sectionId: string, el: Element, phase: Phase): Rect | null {
  const p = dotPlace(sectionId, el, phase);
  if (!p || !view) return null;
  const o = surfaceOrigin();
  const c = clientToStage(sectionId, p.x + o.x, p.y + o.y);
  const size = DOT_SIZE / view.layout.scale;
  return { x: c.x - size / 2, y: c.y - size / 2, width: size, height: size };
}

export function elementIdAt(target: EventTarget | null): string | null {
  const node = target instanceof globalThis.Element ? target.closest(`[${ELEMENT_ID_ATTR}]`) : null;
  return node?.getAttribute(ELEMENT_ID_ATTR) ?? null;
}

/** The topmost page element under a client point, looking through the overlay. */
export function elementIdUnder(clientX: number, clientY: number): string | null {
  for (const node of document.elementsFromPoint(clientX, clientY)) {
    const id = elementIdAt(node);
    if (id) return id;
  }
  return null;
}

/** The point at the middle of the viewport, in the section found there. */
export function visibleCenter(): Placement | null {
  if (!scroller) return null;
  const r = scroller.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const sectionId = sectionAt(cx, cy);
  if (!sectionId) return null;
  const p = clientToStage(sectionId, cx, cy);
  return { sectionId, x: Math.min(PAGE_WIDTH, Math.max(0, p.x)), y: Math.max(0, p.y) };
}

/** Scroll so a section's top is where the page's top is before scrolling. */
export function scrollToSection(sectionId: string): void {
  const node = view?.sectionNode(sectionId);
  if (!node || !scroller) return;
  scroller.scrollTop += node.getBoundingClientRect().top - scroller.getBoundingClientRect().top - (view?.layout.marginY ?? 0);
}

/**
 * Scroll position in screens. Every height on the page is a multiple of the screen,
 * so this survives the canvas changing size (Edit ↔ Preview).
 */
let pendingScreens: number | null = null;

export function setMode(mode: Mode): void {
  const ui = useUi.getState();
  if (ui.mode === mode) return;
  if (scroller && view) pendingScreens = scroller.scrollTop / view.layout.screen;
  ui.set({ mode, editingTextId: null, hoveredId: null, marquee: null, drawRect: null, guides: null, pagePanelOpen: false, pagesOpen: false, ghosts: [], selectedIds: ownerIds(ui) });
}

export const toggleMode = () => setMode(useUi.getState().mode === 'edit' ? 'preview' : 'edit');

/** Called by the canvas once the new size is applied. */
export function restorePendingScroll(): void {
  if (pendingScreens === null || !scroller || !view) return;
  scroller.scrollTop = pendingScreens * view.layout.screen;
  pendingScreens = null;
}

/**
 * Run a change that makes sections longer or shorter (pinning) and keep the same part of the page
 * in the window, also when the change is above it. (At the page's end there may not be room.)
 */
export function keepView(change: () => void): void {
  const before = useDocument.getState().project;
  if (!scroller || !view || !before) return change();
  const at = scroller.scrollTop / view.layout.screen;
  flushSync(change);
  const after = useDocument.getState().project;
  if (!after || after === before) return;
  const old = pageMap(before.sections);
  const i = Math.max(0, old.starts.filter((start) => start <= at + 1e-3).length - 1);
  const [was, is] = [before.sections[i]!, after.sections[i]!];
  let into = at - old.starts[i]!;
  if (was.pin !== is.pin) {
    // Past the pinned stretch the section scrolls away by this much; during it, it stands still.
    const away = into - was.pin;
    into = away > 1e-3 ? is.pin + Math.min(away, is.height) : Math.min(into, is.pin);
  }
  scroller.scrollTop = (pageMap(after.sections).starts[i]! + into) * view.layout.screen;
}

/** Back to the top, for a newly opened page. */
export function resetScroll(): void {
  pendingScreens = null;
  if (scroller) scroller.scrollTop = 0;
}

/** Diameter of a dot in screen pixels (see .overlay__dot). */
export const DOT_SIZE = 7;
/** Snap distance in screen pixels. */
export const SNAP_PX = 6;
