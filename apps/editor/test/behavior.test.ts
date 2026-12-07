import { describe, expect, it } from 'vitest';
import { createEllipse, createSection } from '@mg/schema';
import { defaultMove, defaultRange, posedBox, setRange } from '../src/model/behavior';

describe('defaultRange', () => {
  it('covers the pinned stretch in a pinned section', () => {
    const s = createSection('P', { pin: 3 });
    expect(defaultRange(createEllipse({ y: 600 }), s, 2)).toEqual({ from: 0, to: 3 });
  });

  it('runs from entering at the bottom to 40% up in a normal section, never before the page top', () => {
    const s = createSection('N', { height: 2 });
    expect(defaultRange(createEllipse({ y: 900, height: 180 }), s, 3)).toEqual({ from: 0, to: 0.7 });
    // First section, element near the top: can't start before scroll 0.
    expect(defaultRange(createEllipse({ y: 100, height: 100 }), s, 0).from).toBe(0);
  });
});

describe('posedBox', () => {
  it('shifts, scales around the center and rotates', () => {
    const el = createEllipse({ x: 100, y: 100, width: 200, height: 100 });
    el.move = { ...defaultMove(el, createSection(), 0), start: { dx: 50, dy: -20, scale: 0.5, rotate: 30, opacity: 1, color: null } };
    expect(posedBox(el)).toEqual({ x: 200, y: 105, width: 100, height: 50, rotation: 30 });
  });
});

describe('setRange', () => {
  it('keeps a minimum length, snaps to tenths and to the pinned stretch ends', () => {
    const s = createSection('P', { pin: 2 });
    const move = { start: defaultMove(createEllipse(), s, 0).start, from: 0, to: 2 };
    setRange(move, s, 0, 1.93, 'to', -1);
    expect(move.to).toBe(2); // snapped to the pin end
    setRange(move, s, 1.97, 0, 'from', -1);
    expect(move.from).toBe(1.8); // at least 0.2 before the end
    setRange(move, s, -5, 0, 'both', -1);
    expect(move).toMatchObject({ from: -1, to: -0.8 }); // keeps its length, not before the page top
  });
});
