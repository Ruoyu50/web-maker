import {
  MAX_PIN,
  neutralPose,
  PAGE_WIDTH,
  PHASES,
  SCREEN_HEIGHT,
  stageHeight,
  type Element,
  type Phase,
  type PinMemory,
  type Pose,
  type Section,
} from '@mg/schema';
import { aabb, center, type Box, type Rect } from './geometry';

/** Empty space the editor keeps on each side of the page, in design px (at least). */
export const PASTEBOARD = { x: 280, y: 110 };
/** How much of a pose stays inside that space, so it can be picked up again. */
const REACH = 40;

/** Scroll ranges are kept to tenths of a screen. */
export const RANGE_STEP = 0.1;
/** Shortest move, in screens. */
export const MIN_RANGE = 0.2;

export interface Range {
  from: number;
  to: number;
}

export const roundRange = (v: number) => Math.round(v / RANGE_STEP) * RANGE_STEP;
/** Two decimals, and never -0. */
const tidy = (v: number) => Math.round(v * 100) / 100 || 0;

/** Empty space between the page's edge and a new Enter or Leave pose. */
const OUTSIDE_GAP = 40;

/**
 * Where a new move's pose goes: just outside the page, level with the element. Enter comes from
 * the left, Leave goes to the right.
 */
export function defaultPose(el: Element, phase: Phase): Pose {
  const b = aabb(el);
  const dx = phase === 'enter' ? Math.min(0, b.x) - OUTSIDE_GAP - (b.x + b.width) : Math.max(PAGE_WIDTH, b.x + b.width) + OUTSIDE_GAP - b.x;
  return { ...neutralPose(el.opacity), dx: Math.round(dx) };
}

/**
 * A sensible scroll range for a new move.
 * - In a pinned section: Enter takes the first third of the pinned stretch, Leave the last.
 * - Otherwise Enter runs from when the element's top comes in at the bottom of the window until
 *   its middle is 40% down the window, Leave from when its middle is 30% down until it is gone.
 *   Never before the top of the page.
 */
export function defaultRange(el: Element, phase: Phase, section: Section, sectionStart: number): Range {
  if (section.pin > 0) {
    const third = Math.max(MIN_RANGE, roundRange(section.pin / 3));
    return phase === 'enter' ? { from: 0, to: tidy(third) } : { from: tidy(section.pin - third), to: section.pin };
  }
  const middle = (el.y + el.height / 2) / SCREEN_HEIGHT;
  const from = Math.max(-sectionStart, roundRange(phase === 'enter' ? el.y / SCREEN_HEIGHT - 1 : middle - 0.3));
  const to = Math.max(from + MIN_RANGE * 2, roundRange(phase === 'enter' ? middle - 0.4 : (el.y + el.height) / SCREEN_HEIGHT));
  return { from: tidy(from), to: tidy(to) };
}

/**
 * Put a move at its default range, making room for it: Leave never starts before Enter has
 * ended. If Enter runs into the new Leave it is shortened (a new Enter fits before the Leave).
 */
function placeMove(el: Element, phase: Phase, section: Section, sectionStart: number): void {
  const move = el[phase];
  if (!move) return;
  const r = defaultRange(el, phase, section, sectionStart);
  if (phase === 'enter' && el.leave && r.to > el.leave.from) {
    r.to = el.leave.from;
    r.from = tidy(Math.min(r.from, r.to - MIN_RANGE));
  }
  if (phase === 'leave' && el.enter && el.enter.to > r.from) {
    const end = defaultRange(el, 'enter', section, sectionStart).to;
    el.enter.to = tidy(Math.max(el.enter.from + MIN_RANGE, Math.min(el.enter.to, end)));
    r.from = Math.max(r.from, el.enter.to);
    r.to = tidy(Math.max(r.to, r.from + MIN_RANGE));
  }
  Object.assign(move, r);
}

/** Turn a move on, with a default pose and range. */
export function addMove(el: Element, phase: Phase, section: Section, sectionStart: number): void {
  if (el[phase]) return;
  el[phase] = { pose: defaultPose(el, phase), from: 0, to: 1, clearWindow: true };
  placeMove(el, phase, section, sectionStart);
}

/**
 * A sensible "Fade out after" point, in screens into the section.
 * - In a pinned section: halfway through the pinned stretch (a caption swap).
 * - Otherwise: when the element's middle reaches the top quarter of the window.
 */
export function defaultFadeOut(el: Element, section: Section, sectionStart: number): number {
  if (section.pin > 0) return tidy(roundRange(section.pin / 2));
  return tidy(Math.max(-sectionStart, roundRange((el.y + el.height / 2) / SCREEN_HEIGHT - 0.25)));
}

/** The element's box in one of its poses (center shifted, scaled around the center, rotated). */
export function posedBox(el: Element, phase: Phase): Box {
  const pose = el[phase]?.pose;
  if (!pose) return { x: el.x, y: el.y, width: el.width, height: el.height, rotation: el.rotation };
  const width = el.width * pose.scale;
  const height = el.height * pose.scale;
  const cx = el.x + el.width / 2 + pose.dx;
  const cy = el.y + el.height / 2 + pose.dy;
  return { x: cx - width / 2, y: cy - height / 2, width, height, rotation: el.rotation + pose.rotate };
}

/** Change where an element is while its Enter and Leave poses stay where they are on the page. */
export function keepPoses(el: Element, change: () => void): void {
  const before = center(el);
  change();
  const after = center(el);
  for (const phase of PHASES) {
    const pose = el[phase]?.pose;
    if (!pose) continue;
    pose.dx = tidy(pose.dx + before.x - after.x);
    pose.dy = tidy(pose.dy + before.y - after.y);
  }
}

/**
 * Keep a dragged pose within reach: part of it always stays in the empty space the editor shows
 * around the page. A pose that is already further out may stay as far out as it is.
 */
export function reachable(b: Rect, dx: number, dy: number, section: Section): { dx: number; dy: number } {
  const limit = (d: number, start: number, size: number, space: number, page: number) =>
    Math.min(Math.max(d, Math.min(0, REACH - space - (start + size))), Math.max(0, page + space - REACH - start));
  return {
    dx: limit(dx, b.x, b.width, PASTEBOARD.x, PAGE_WIDTH),
    dy: limit(dy, b.y, b.height, PASTEBOARD.y, stageHeight(section)),
  };
}

export type Edge = 'from' | 'to' | 'both';

/**
 * Set a move's range, keeping it at least MIN_RANGE long, not before the page's top (`minFrom`),
 * and Leave after Enter. `edge` says which end changes ('both' = the whole move, keeping its length).
 */
export function setRange(el: Element, phase: Phase, from: number, to: number, edge: Edge, minFrom: number): void {
  const move = el[phase];
  if (!move) return;
  const min = phase === 'leave' && el.enter ? el.enter.to : minFrom;
  const max = phase === 'enter' && el.leave ? el.leave.from : Infinity;
  if (edge === 'both') {
    const len = move.to - move.from;
    move.from = tidy(Math.max(min, Math.min(from, max - len)));
    move.to = tidy(move.from + len);
  } else if (edge === 'from') {
    move.from = tidy(Math.max(min, Math.min(from, move.to - MIN_RANGE)));
  } else {
    move.to = tidy(Math.min(max, Math.max(to, move.from + MIN_RANGE)));
  }
}

/** Shift Enter and Leave together (dragging the stretch in between). */
export function shiftRanges(el: Element, delta: number, minFrom: number): void {
  const first = el.enter ?? el.leave;
  if (!first) return;
  const d = Math.max(delta, minFrom - first.from);
  for (const move of [el.enter, el.leave]) {
    if (!move) continue;
    move.from = tidy(move.from + d);
    move.to = tidy(move.to + d);
  }
}

/** While dragging: snap to tenths of a screen and to the pinned stretch's ends. */
export function snapRange(v: number, section: Section): number {
  if (section.pin > 0) {
    for (const t of [0, section.pin]) if (Math.abs(v - t) < RANGE_STEP * 1.5) return t;
  }
  return roundRange(v);
}

/** Follow a pinned stretch that changed length from `old`: nothing plays past its new end. */
export function fitToPin(el: Element, old: number, pin: number): void {
  if (pin <= 0) return;
  const { enter, leave } = el;
  if (leave && old > 0 && leave.to === old && pin > old) {
    // It ran up to the end of the stretch: it still does, and the element stays longer.
    leave.from = tidy(leave.from + pin - old);
    leave.to = pin;
  }
  if (leave && leave.to > pin) {
    leave.to = Math.max(pin, MIN_RANGE);
    leave.from = tidy(Math.min(leave.from, leave.to - MIN_RANGE));
  }
  if (enter && enter.to > pin) enter.to = Math.max(enter.from + MIN_RANGE, pin);
  if (enter && leave && enter.to > leave.from) {
    enter.to = leave.from;
    enter.from = tidy(Math.min(enter.from, enter.to - MIN_RANGE));
  }
}

/** Screens a section stays pinned for when it is pinned for the first time. */
export const DEFAULT_PIN = 2;

/** Change how long a pinned section stays pinned. */
export function setPinLength(s: Section, pin: number): void {
  const old = s.pin;
  s.pin = Math.max(0.5, Math.min(MAX_PIN, Math.round(pin * 2) / 2));
  for (const el of s.elements) fitToPin(el, old, s.pin);
}

/**
 * Pin a section, or stop pinning it. Being pinned and not are two states that each keep their own
 * length, height and Enter / Leave times, so switching back brings back what was there. A move
 * without times for the pinned state gets the default ones, spread over the pinned stretch.
 */
export function togglePin(s: Section, sectionStart: number): void {
  const back = s.pinMemory;
  const times: PinMemory['times'] = {};
  for (const el of s.elements) if (el.enter || el.leave) times[el.id] = { enter: rangeOf(el, 'enter'), leave: rangeOf(el, 'leave') };
  s.pinMemory = { pin: s.pin, height: s.height, times };
  const on = s.pin === 0;
  s.pin = on ? back?.pin || DEFAULT_PIN : 0;
  // A pinned section's stage is one screen tall.
  s.height = on ? 1 : (back?.height ?? s.height);
  for (const el of s.elements) {
    let mixed = false;
    for (const phase of PHASES) {
      const move = el[phase];
      if (!move) continue;
      const known = back?.times[el.id]?.[phase];
      if (known) Object.assign(move, known);
      else {
        mixed = true;
        if (on) Object.assign(move, defaultRange(el, phase, s, sectionStart));
      }
    }
    if (!mixed) continue;
    if (on) fitToPin(el, s.pin, s.pin);
    else if (el.enter && el.leave && el.leave.from < el.enter.to) {
      el.leave.from = el.enter.to;
      el.leave.to = tidy(Math.max(el.leave.to, el.leave.from + MIN_RANGE));
    }
  }
}

function rangeOf(el: Element, phase: Phase): Range | null {
  const move = el[phase];
  return move && { from: move.from, to: move.to };
}
