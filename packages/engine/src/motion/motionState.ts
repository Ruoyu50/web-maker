/**
 * Animated values for one node, kept apart from the element's own geometry and style.
 *
 * GSAP tweens these plain objects; `writeMotion` maps them to CSS properties the renderer
 * never sets (`translate`, `scale`, `filter`, `clip-path`), so animation and rendering don't
 * fight: the renderer owns left/top/size/rotation/opacity, motion owns the rest.
 *
 * Channels are separate so effects stack: an in-track's `scale`, an emphasis pulse's
 * `emScale` and a loop's `lpScale` multiply; `y` and `lpY` add.
 */
export interface MotionState {
  /** Stage pixels, in the parent's (unrotated) frame. */
  x: number;
  y: number;
  scale: number;
  opacity: number;
  /** Pixels. */
  blur: number;
  /** clip-path inset, percent of the box, per side. */
  clipT: number;
  clipR: number;
  clipB: number;
  clipL: number;
  /** Emphasis channel. */
  emScale: number;
  /** Loop channels. */
  lpScale: number;
  lpY: number;
}

export const REST: Readonly<MotionState> = Object.freeze({
  x: 0,
  y: 0,
  scale: 1,
  opacity: 1,
  blur: 0,
  clipT: 0,
  clipR: 0,
  clipB: 0,
  clipL: 0,
  emScale: 1,
  lpScale: 1,
  lpY: 0,
});

export type MotionKey = keyof MotionState;

/** The rest values for the given keys (what an "in" ends on and an "out" starts from). */
export function restFor(keys: readonly MotionKey[]): Partial<MotionState> {
  return Object.fromEntries(keys.map((k) => [k, REST[k]]));
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/**
 * How motion opacity reaches the screen.
 * - filter (default): `filter: opacity()`, so the element's own `opacity` stays the renderer's.
 * - opacity: multiplies into the node's `opacity`; only safe while nothing re-renders the node
 *   during playback (true for the page runtime). Kept for the WebKit performance comparison.
 */
export type FadeProperty = 'filter' | 'opacity';

/** CSS for a motion state; empty strings where the value is at rest. */
export function motionCss(m: MotionState, fade: FadeProperty = 'filter') {
  const tx = m.x;
  const ty = m.y + m.lpY;
  const scale = m.scale * m.emScale * m.lpScale;
  const filters: string[] = [];
  if (m.blur > 0.001) filters.push(`blur(${round(m.blur)}px)`);
  if (fade === 'filter' && m.opacity < 0.999) filters.push(`opacity(${round(Math.max(0, m.opacity))})`);
  const clipped = m.clipT || m.clipR || m.clipB || m.clipL;
  return {
    translate: tx || ty ? `${round(tx)}px ${round(ty)}px` : '',
    scale: Math.abs(scale - 1) > 0.0001 ? String(round(scale)) : '',
    filter: filters.join(' '),
    clipPath: clipped
      ? `inset(${round(m.clipT)}% ${round(m.clipR)}% ${round(m.clipB)}% ${round(m.clipL)}%)`
      : '',
  };
}

/** A node plus its motion values. `write()` pushes the values to the node's style. */
export interface MotionTarget {
  readonly id: string;
  readonly node: HTMLElement;
  readonly state: MotionState;
  write(): void;
  /** Back to rest and clear the motion CSS. */
  reset(): void;
}

export function createMotionTarget(id: string, node: HTMLElement, fade: FadeProperty = 'filter'): MotionTarget {
  const state: MotionState = { ...REST };
  // The element's own opacity, as rendered; only used when fading through `opacity`.
  const baseOpacity = node.style.opacity;
  let last = '';
  const target: MotionTarget = {
    id,
    node,
    state,
    write() {
      const css = motionCss(state, fade);
      const opacity = fade === 'opacity' && state.opacity < 0.999 ? String(round(Math.max(0, state.opacity) * Number(baseOpacity || 1))) : baseOpacity;
      const key = `${css.translate}|${css.scale}|${css.filter}|${css.clipPath}|${opacity}`;
      if (key === last) return;
      last = key;
      const s = node.style;
      s.setProperty('translate', css.translate);
      s.setProperty('scale', css.scale);
      s.setProperty('filter', css.filter);
      s.setProperty('clip-path', css.clipPath);
      if (fade === 'opacity') s.opacity = opacity;
    },
    reset() {
      Object.assign(state, REST);
      target.write();
    },
  };
  return target;
}
