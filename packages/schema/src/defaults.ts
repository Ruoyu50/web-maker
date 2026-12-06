import { createId } from './common';
import type {
  EllipseElement,
  GroupElement,
  ImageElement,
  RectElement,
  TextElement,
} from './element';
import type { FeelPreset } from './feel';
import { PROJECT_VERSION, type Asset, type Project, type Tokens } from './project';
import type { Section } from './section';
import type { Stagger, Track, TrackKind } from './track';

export const FEEL_IDS = {
  light: 'feel-light',
  heavy: 'feel-heavy',
  bouncy: 'feel-bouncy',
  smooth: 'feel-smooth',
} as const;

export function builtInFeels(): FeelPreset[] {
  return [
    { id: FEEL_IDS.light, name: 'Light', builtIn: true, duration: 0.45, ease: 'power2.out', extra: { distance: 0.8 } },
    { id: FEEL_IDS.heavy, name: 'Heavy', builtIn: true, duration: 1.0, ease: 'power4.out', extra: { distance: 1.2 } },
    { id: FEEL_IDS.bouncy, name: 'Bouncy', builtIn: true, duration: 0.8, ease: 'back.out(1.8)', extra: { distance: 1 } },
    { id: FEEL_IDS.smooth, name: 'Smooth', builtIn: true, duration: 0.8, ease: 'sine.inOut', extra: { distance: 1 } },
  ];
}

export const TOKEN_IDS = {
  ink: 'color-ink',
  paper: 'color-paper',
  accent: 'color-accent',
  muted: 'color-muted',
  body: 'font-body',
  display: 'font-display',
} as const;

export function defaultTokens(): Tokens {
  return {
    colors: [
      { id: TOKEN_IDS.ink, name: 'Ink', value: '#111111' },
      { id: TOKEN_IDS.paper, name: 'Paper', value: '#ffffff' },
      { id: TOKEN_IDS.accent, name: 'Accent', value: '#ff4d2e' },
      { id: TOKEN_IDS.muted, name: 'Muted', value: '#8a8a8a' },
    ],
    fonts: [
      { id: TOKEN_IDS.body, name: 'Body', family: 'Inter', fallback: 'system-ui, -apple-system, sans-serif' },
      { id: TOKEN_IDS.display, name: 'Display', family: 'Georgia', fallback: 'serif' },
    ],
  };
}

export const DEFAULT_STAGE = { width: 1920, height: 1080 } as const;

export function createSection(name = 'Section 1'): Section {
  return {
    id: createId('sec'),
    name,
    template: 'auto',
    templateOptions: { scrollLength: 3, showProgress: true },
    background: { color: '#ffffff', imageAssetId: null, fit: 'cover' },
    stage: { ...DEFAULT_STAGE },
    transition: { effect: 'none', direction: 'up', feel: { kind: 'preset', presetId: FEEL_IDS.smooth } },
    elements: [],
    sequence: [],
  };
}

export function createProject(name = 'Untitled'): Project {
  const now = Date.now();
  return {
    version: PROJECT_VERSION,
    id: createId('prj'),
    name,
    tokens: defaultTokens(),
    feels: builtInFeels(),
    defaultFeelId: FEEL_IDS.smooth,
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
    x: init.x ?? 0,
    y: init.y ?? 0,
    width: init.width ?? w,
    height: init.height ?? h,
    rotation: 0,
    opacity: 1,
    parentId: null,
    locked: false,
    hidden: false,
    /** New elements have no animation; the user adds tracks. */
    tracks: [],
  };
}

export function createRect(init: BoxInit = {}): RectElement {
  return {
    ...base(init, 'Rectangle', 200, 200),
    type: 'rect',
    style: { fill: '#d9d9d9', stroke: '#111111', strokeWidth: 0, cornerRadius: 0 },
  };
}

export function createEllipse(init: BoxInit = {}): EllipseElement {
  return {
    ...base(init, 'Ellipse', 200, 200),
    type: 'ellipse',
    style: { fill: '#d9d9d9', stroke: '#111111', strokeWidth: 0 },
  };
}

export function createText(init: BoxInit & { text?: string } = {}): TextElement {
  return {
    ...base(init, 'Text', 400, 80),
    type: 'text',
    style: {
      text: init.text ?? 'Text',
      fontFamily: { token: TOKEN_IDS.body },
      fontSize: 48,
      fontWeight: 400,
      lineHeight: 1.2,
      letterSpacing: 0,
      color: '#111111',
      align: 'left',
    },
  };
}

export function createImage(asset: Asset, init: BoxInit = {}): ImageElement {
  return {
    ...base(init, asset.name || 'Image', asset.width, asset.height),
    type: 'image',
    style: { assetId: asset.id, fit: 'cover', cornerRadius: 0 },
    alt: '',
  };
}

export function createGroup(init: BoxInit = {}): GroupElement {
  return { ...base(init, 'Group', 0, 0), type: 'group' };
}

/**
 * Track defaults. In: fade, project default feel, after previous.
 * Out: reverse of the in effect, leaves when the next element enters (or at section end).
 */
export function createTrack(kind: TrackKind, defaultFeelId: string, effectId?: string): Track {
  const defaults: Record<TrackKind, string> = {
    in: 'fade',
    out: 'fade',
    emphasis: 'pulse',
    loop: 'breathe',
    scroll: 'parallax',
    interaction: 'hoverScale',
  };
  return {
    id: createId('trk'),
    kind,
    enabled: true,
    effect: { id: effectId ?? defaults[kind], params: {} },
    feel: { kind: 'preset', presetId: defaultFeelId },
    trigger:
      kind === 'interaction'
        ? { type: 'hover', targetId: null }
        : kind === 'scroll'
          ? { type: 'scroll', start: 'top bottom', end: 'bottom top', scrub: true }
          : { type: 'section' },
    timing: { mode: kind === 'out' ? 'withNextIn' : 'afterPrevious', offset: 0 },
    stagger: null,
    keyframes: [],
  };
}

/**
 * Default stagger: left to right, 0.1 s apart. `batchId` links tracks created together on a
 * multi-selection; `children` runs a group's track on each child instead.
 */
export function createStagger(target: Stagger['target'], batchId: string | null = null): Stagger {
  return {
    target,
    batchId: target === 'batch' ? (batchId ?? createId('batch')) : null,
    order: 'leftToRight',
    interval: 0.1,
    seed: Math.floor(Math.random() * 2 ** 31),
  };
}
