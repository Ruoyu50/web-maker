import type { Section } from '@mg/schema';
import type { Point } from '../../model/geometry';
import { useUi } from '../../store/uiStore';

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 8;
const FIT_PADDING = 48;

/** The canvas viewport element, registered by <Canvas> so shortcuts can zoom. */
let viewportEl: HTMLElement | null = null;
export function registerViewport(el: HTMLElement | null) {
  viewportEl = el;
}
export function getViewport() {
  return viewportEl;
}

export function clientToStage(clientX: number, clientY: number): Point {
  const r = viewportEl?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const { zoom, panX, panY } = useUi.getState();
  return { x: (clientX - r.left - panX) / zoom, y: (clientY - r.top - panY) / zoom };
}

/** Zoom keeping the given viewport-relative point fixed (defaults to the center). */
export function zoomTo(nextZoom: number, anchor?: Point) {
  const { zoom, panX, panY } = useUi.getState();
  const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
  const r = viewportEl?.getBoundingClientRect();
  const a = anchor ?? { x: (r?.width ?? 0) / 2, y: (r?.height ?? 0) / 2 };
  const sx = (a.x - panX) / zoom;
  const sy = (a.y - panY) / zoom;
  useUi.getState().set({ zoom: z, panX: a.x - sx * z, panY: a.y - sy * z });
}

export function zoomBy(factor: number, anchor?: Point) {
  zoomTo(useUi.getState().zoom * factor, anchor);
}

export function zoomToFit(section: Section | null) {
  if (!viewportEl || !section) return;
  const { width, height } = viewportEl.getBoundingClientRect();
  if (width === 0 || height === 0) return;
  const zoom = Math.min(
    (width - FIT_PADDING * 2) / section.stage.width,
    (height - FIT_PADDING * 2) / section.stage.height,
  );
  const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  useUi.getState().set({
    zoom: z,
    panX: (width - section.stage.width * z) / 2,
    panY: (height - section.stage.height * z) / 2,
  });
}
