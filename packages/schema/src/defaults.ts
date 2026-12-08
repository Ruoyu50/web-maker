import { defaultBehavior } from './behavior';
import { createId } from './common';
import type { EllipseElement, ImageElement, RectElement, TextElement, TextRole } from './element';
import { PROJECT_VERSION, type Asset, type Project, type TypeScale } from './project';
import { PAGE_WIDTH, SCREEN_HEIGHT } from './page';
import type { Section } from './section';

/** Warm off-white, ink, orange accent, stone. */
export const DEFAULT_PALETTE = ['#F4F1EA', '#111111', '#FF5A1F', '#D9D4C7'];

export const SYSTEM_SANS = '"Inter", "Helvetica Neue", Helvetica, Arial, system-ui, sans-serif';

export function defaultTypeScale(): TypeScale {
  return {
    family: SYSTEM_SANS,
    h1: { size: 128, weight: 700, lineHeight: 1, letterSpacing: -0.03 },
    h2: { size: 56, weight: 600, lineHeight: 1.1, letterSpacing: -0.01 },
    body: { size: 24, weight: 400, lineHeight: 1.5, letterSpacing: 0 },
  };
}

export function createSection(name = 'Section 1', init: Partial<Omit<Section, 'id'>> = {}): Section {
  return { id: createId('sec'), name, height: 1, pin: 0, background: DEFAULT_PALETTE[0]!, elements: [], ...init };
}

export function createProject(name = 'Untitled'): Project {
  const now = Date.now();
  return {
    version: PROJECT_VERSION,
    id: createId('prj'),
    name,
    palette: [...DEFAULT_PALETTE],
    type: defaultTypeScale(),
    sections: [createSection()],
    assets: [],
    createdAt: now,
    updatedAt: now,
  };
}

interface BoxInit {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  name?: string;
}

function base(init: BoxInit, fallbackName: string, w: number, h: number) {
  return {
    id: createId('el'),
    name: init.name ?? fallbackName,
    x: init.x ?? (PAGE_WIDTH - (init.width ?? w)) / 2,
    y: init.y ?? (SCREEN_HEIGHT - (init.height ?? h)) / 2,
    width: init.width ?? w,
    height: init.height ?? h,
    rotation: 0,
    opacity: 1,
    ...defaultBehavior(),
  };
}

export function createRect(init: BoxInit & { fill?: string; radius?: number } = {}): RectElement {
  return {
    ...base(init, 'Rectangle', 240, 240),
    type: 'rect',
    style: { fill: init.fill ?? DEFAULT_PALETTE[3]!, radius: init.radius ?? 0 },
  };
}

export function createEllipse(init: BoxInit & { fill?: string } = {}): EllipseElement {
  return { ...base(init, 'Circle', 200, 200), type: 'ellipse', style: { fill: init.fill ?? DEFAULT_PALETTE[2]! } };
}

export function createText(init: BoxInit & { text?: string; role?: TextRole } = {}): TextElement {
  return {
    ...base(init, 'Text', 560, 80),
    type: 'text',
    style: { text: init.text ?? 'Text', role: init.role ?? 'h2', color: DEFAULT_PALETTE[1]!, align: 'left' },
  };
}

export function createImage(asset: Asset, init: BoxInit = {}): ImageElement {
  return {
    ...base(init, asset.name || 'Image', asset.width, asset.height),
    type: 'image',
    style: { assetId: asset.id, fit: 'cover', radius: 0 },
    alt: '',
  };
}
