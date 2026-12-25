import { PHASES, type Element, type Phase } from '@mg/schema';

/**
 * Everything an element's behaviors contribute at one moment. The player (and the editor's
 * ghosts) only ever change these numbers; `composeVisual` turns them into
 * one transform, one opacity and one color, so the behaviors never fight over `transform`.
 */
export interface MotionState {
  /** Enter: 0 = the pose it comes from, 1 = normal pose. Already eased. */
  enter: number;
  /** Leave: 0 = normal pose, 1 = the pose it goes to. Already eased. */
  leave: number;
  /** Appear: 0 = hidden, 1 = shown. Already eased. */
  appear: number;
  /** Parallax offset in design px (vertical). */
  parallax: number;
  /** "Fade out after": 0 = shown, 1 = faded out. Already eased. */
  out: number;
}

export const REST: MotionState = { enter: 1, leave: 0, appear: 1, parallax: 0, out: 0 };
/** The far end of each move, everything else at rest: what the editor's ghosts show. */
export const FAR_POSE: Record<Phase, MotionState> = { enter: { ...REST, enter: 0 }, leave: { ...REST, leave: 1 } };

/** Extra offset (design px) of each pose, on top of its own. See `windowShift`. */
export type PoseShifts = Partial<Record<Phase, { x: number; y: number }>>;

export interface Visual {
  /** CSS transform in stage (design) px, '' when none. */
  transform: string;
  opacity: number;
  /** Fill (shapes) or text color; null for images. */
  color: string | null;
}

/** Design px a "Rise" travels. */
export const RISE_DISTANCE = 80;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function baseColor(el: Element): string | null {
  if (el.type === 'rect' || el.type === 'ellipse') return el.style.fill;
  if (el.type === 'text') return el.style.color;
  return null;
}

/**
 * The element's look for a motion state. With `reduced` (prefers-reduced-motion) nothing
 * moves, scales or rotates: appears become fades, Enter keeps only opacity and color, and Leave
 * fades the element out where it is (it would otherwise never go).
 */
export function composeVisual(el: Element, state: MotionState, reduced = false, shifts: PoseShifts = {}): Visual {
  let tx = 0;
  let ty = 0;
  let scale = 1;
  let rotation = el.rotation;
  let opacity = el.opacity;
  let color = baseColor(el);

  for (const phase of PHASES) {
    const pose = el[phase]?.pose;
    // How far the element is from its normal pose (0) towards this one (1).
    const away = phase === 'enter' ? 1 - state.enter : state.leave;
    if (!pose || away === 0) continue;
    opacity = lerp(opacity, reduced && phase === 'leave' ? 0 : pose.opacity, away);
    if (color !== null && pose.color) color = mixColor(color, pose.color, away);
    if (!reduced) {
      tx += (pose.dx + (shifts[phase]?.x ?? 0)) * away;
      ty += (pose.dy + (shifts[phase]?.y ?? 0)) * away;
      scale *= lerp(1, pose.scale, away);
      rotation += pose.rotate * away;
    }
  }

  const a = state.appear;
  const type = reduced && el.appear.type !== 'none' ? 'fade' : el.appear.type;
  switch (type) {
    case 'fade':
      opacity *= clamp01(a);
      break;
    case 'rise':
      opacity *= clamp01(a);
      ty += RISE_DISTANCE * (1 - a);
      break;
    case 'pop':
      opacity *= clamp01(a * 3);
      scale *= Math.max(0, 0.3 + 0.7 * a);
      break;
    case 'scale':
      opacity *= clamp01(a);
      scale *= 0.85 + 0.15 * a;
      break;
  }

  opacity *= 1 - clamp01(state.out);
  if (!reduced) ty += state.parallax;

  return { transform: transformString(tx, ty, rotation, scale), opacity: clamp01(opacity), color };
}

function transformString(tx: number, ty: number, rotation: number, scale: number): string {
  const parts: string[] = [];
  if (tx || ty) parts.push(`translate(${r(tx)}px, ${r(ty)}px)`);
  if (rotation) parts.push(`rotate(${r(rotation)}deg)`);
  if (scale !== 1) parts.push(`scale(${r(scale, 4)})`);
  return parts.join(' ');
}

const r = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Write a composed visual onto an element node. */
export function applyMotion(node: HTMLElement, el: Element, visual: Visual): void {
  const s = node.style;
  s.transform = visual.transform;
  s.opacity = visual.opacity === 1 ? '' : String(r(visual.opacity, 3));
  if (visual.color !== null) {
    if (el.type === 'text') s.color = visual.color;
    else s.background = visual.color;
  }
}

/** Linear mix of two #rgb / #rrggbb / rgb() colors; anything else switches halfway. */
export function mixColor(from: string, to: string, t: number): string {
  const a = parseColor(from);
  const b = parseColor(to);
  if (!a || !b) return t < 0.5 ? from : to;
  if (t <= 0) return from;
  if (t >= 1) return to;
  const c = a.map((v, i) => Math.round(lerp(v, b[i]!, t)));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function parseColor(color: string): [number, number, number] | null {
  const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  let hex = color.trim();
  if (/^#[0-9a-f]{3}$/i.test(hex)) hex = `#${[...hex.slice(1)].map((c) => c + c).join('')}`;
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
