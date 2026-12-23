import { describe, expect, it } from 'vitest';
import { createEllipse, createSection, neutralPose, type Element } from '@mg/schema';
import { addMove, defaultRange, fitToPin, keepPoses, posedBox, reachable, setRange, shiftRanges, snapRange } from '../src/model/behavior';

const pinned = createSection('P', { pin: 3 });

/** A 200 × 100 ellipse at (600, 300) that enters and leaves at these times. */
function ball(enter: [number, number] | null, leave: [number, number] | null): Element {
  const el = createEllipse({ x: 600, y: 300, width: 200, height: 100 });
  const move = (r: [number, number] | null, dx: number) => r && { pose: { ...neutralPose(), dx }, from: r[0], to: r[1], clearWindow: true };
  el.enter = move(enter, -900);
  el.leave = move(leave, 900);
  return el;
}
const times = (el: Element) => [el.enter, el.leave].map((m) => m && [m.from, m.to]);

describe('new moves', () => {
  it('Enter comes from outside the page on the left, Leave goes out on the right, level with the element', () => {
    const el = ball(null, null);
    el.rotation = 90; // 100 wide, 200 tall on the page
    addMove(el, 'enter', pinned, 0);
    addMove(el, 'leave', pinned, 0);
    expect(el.enter!.pose).toMatchObject({ dx: -790, dy: 0 }); // right edge 750 → -40
    expect(el.leave!.pose).toMatchObject({ dx: 830, dy: 0 }); // left edge 650 → 1480
  });

  it('an element that already sticks out of the page still doesn’t overlap its poses', () => {
    const el = ball(null, null);
    el.x = -150;
    addMove(el, 'enter', pinned, 0);
    const box = posedBox(el, 'enter');
    expect(box.x + box.width).toBeLessThan(el.x);
  });

  it('in a pinned section take the first and the last third', () => {
    const el = ball(null, null);
    addMove(el, 'enter', pinned, 0);
    addMove(el, 'leave', pinned, 0);
    expect(times(el)).toEqual([[0, 1], [2, 3]]);
    const short = createSection('S', { pin: 0.5 });
    expect([defaultRange(el, 'enter', short, 0), defaultRange(el, 'leave', short, 0)]).toEqual([{ from: 0, to: 0.2 }, { from: 0.3, to: 0.5 }]);
  });

  it('otherwise run while the element comes in and goes out, never before the page top', () => {
    const s = createSection('N', { height: 2 });
    const el = createEllipse({ y: 900, height: 180 });
    expect(defaultRange(el, 'enter', s, 3)).toEqual({ from: 0, to: 0.7 });
    expect(defaultRange(el, 'leave', s, 3)).toEqual({ from: 0.8, to: 1.2 });
    expect(defaultRange(createEllipse({ y: 100, height: 100 }), 'enter', s, 0).from).toBe(0);
  });

  it('a new Leave shortens an Enter that fills the whole stretch; a new Enter fits before the Leave', () => {
    const el = ball([0, 3], null);
    addMove(el, 'leave', pinned, 0);
    expect(times(el)).toEqual([[0, 1], [2, 3]]);
    const other = ball(null, [0.5, 3]);
    addMove(other, 'enter', pinned, 0);
    expect(times(other)).toEqual([[0, 0.5], [0.5, 3]]);
  });
});

describe('poses', () => {
  it('posedBox shifts, scales around the center and rotates', () => {
    const el = ball([0, 1], null);
    Object.assign(el.enter!.pose, { dx: 50, dy: -20, scale: 0.5, rotate: 30 });
    expect(posedBox(el, 'enter')).toEqual({ x: 700, y: 305, width: 100, height: 50, rotation: 30 });
  });

  it('keepPoses moves the element and leaves both poses where they are', () => {
    const el = ball([0, 1], [2, 3]);
    const before = [posedBox(el, 'enter'), posedBox(el, 'leave')];
    keepPoses(el, () => void ((el.x += 130), (el.y -= 45)));
    expect([posedBox(el, 'enter'), posedBox(el, 'leave')]).toEqual(before);
    expect([el.x, el.y]).toEqual([730, 255]);
  });

  it('reachable lets a pose go fully outside on every side but never out of the space around the page', () => {
    const box = { x: 600, y: 300, width: 200, height: 100 };
    expect(reachable(box, -5000, -5000, pinned)).toEqual({ dx: -1040, dy: -470 }); // right edge -240, bottom -70
    expect(reachable(box, 5000, 5000, pinned)).toEqual({ dx: 1080, dy: 670 }); // left edge 1680, top 970
    // Already further out: it may stay there or come back.
    expect(reachable({ ...box, x: -3000 }, -10, 0, pinned)).toEqual({ dx: 0, dy: 0 });
    expect(reachable({ ...box, x: -3000 }, 500, 0, pinned)).toEqual({ dx: 500, dy: 0 });
  });
});

describe('timing', () => {
  it('keeps a minimum length and Leave after Enter', () => {
    const el = ball([0, 1], [2, 3]);
    setRange(el, 'enter', 0, 2.6, 'to', -1);
    setRange(el, 'leave', 1.2, 3, 'from', -1);
    expect(times(el)).toEqual([[0, 2], [2, 3]]);
    setRange(el, 'enter', 1.95, 0, 'from', -1);
    setRange(el, 'leave', 0, 2.05, 'to', -1);
    expect(times(el)).toEqual([[1.8, 2], [2, 2.2]]);
  });

  it('moves a whole move up to its neighbour, or both together, not before the page top', () => {
    const el = ball([0, 0.5], [1, 1.5]);
    setRange(el, 'enter', 3, 3.5, 'both', -1);
    expect(times(el)).toEqual([[0.5, 1], [1, 1.5]]);
    shiftRanges(el, -5, -1);
    expect(times(el)).toEqual([[-1, -0.5], [-0.5, 0]]);
  });

  it('snaps to tenths and to the pinned stretch ends', () => {
    expect([snapRange(2.88, pinned), snapRange(1.234, pinned)].map((v) => Number(v.toFixed(3)))).toEqual([3, 1.2]);
  });

  it('follows a pinned stretch that gets shorter or longer', () => {
    const el = ball([0, 1], [2, 3]);
    fitToPin(el, 3, 5);
    expect(times(el)).toEqual([[0, 1], [4, 5]]);
    fitToPin(el, 5, 0.5);
    expect(times(el)).toEqual([[0, 0.3], [0.3, 0.5]]);
    const only = ball([0, 3], null);
    fitToPin(only, 3, 2);
    expect(times(only)).toEqual([[0, 2], null]);
  });
});
