import { describe, expect, it } from 'vitest';
import { aabb, corners, lineCrosses, normalizeAngle } from '../src/model/geometry';
import { reorderZ, transferElements } from '../src/model/sectionOps';
import { snapBox, snapTargets, snapValue } from '../src/model/snap';
import { moveParts, resizeBox, rotateElements, scaleElements } from '../src/model/transform';
import { names, rect, sectionWith } from './helpers';

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe('geometry', () => {
  it('knows whether a line touches a rect', () => {
    const r = { x: 10, y: 10, width: 10, height: 10 };
    expect([lineCrosses({ x: 0, y: 15 }, { x: 30, y: 15 }, r), lineCrosses({ x: 0, y: 0 }, { x: 30, y: 30 }, r)]).toEqual([true, true]);
    expect([lineCrosses({ x: 0, y: 5 }, { x: 30, y: 5 }, r), lineCrosses({ x: 0, y: 15 }, { x: 5, y: 15 }, r), lineCrosses({ x: 0, y: 25 }, { x: 25, y: 35 }, r)]).toEqual([false, false, false]);
  });

  it('computes rotated corners and bounds', () => {
    const b = { x: 0, y: 0, width: 100, height: 100, rotation: 90 };
    close(corners(b)[0]!.x, 100);
    close(corners(b)[0]!.y, 0);
    const r = aabb({ x: 0, y: 0, width: 100, height: 0, rotation: 45 });
    close(r.width, Math.SQRT1_2 * 100);
  });

  it('normalizes angles to (-180, 180]', () => {
    expect(normalizeAngle(190)).toBe(-170);
    expect(normalizeAngle(-180)).toBe(180);
    expect(normalizeAngle(360)).toBe(0);
  });
});

describe('resizeBox', () => {
  const box = { x: 0, y: 0, width: 100, height: 50, rotation: 0 };
  const opts = { keepAspect: false, fromCenter: false };

  it('keeps the opposite corner fixed', () => {
    expect(resizeBox(box, { hx: 1, hy: 1 }, { x: 20, y: 10 }, opts)).toEqual({ ...box, width: 120, height: 60 });
    expect(resizeBox(box, { hx: -1, hy: -1 }, { x: 20, y: 10 }, opts)).toEqual({ x: 20, y: 10, width: 80, height: 40, rotation: 0 });
  });

  it('edge handles change one axis', () => {
    expect(resizeBox(box, { hx: 0, hy: 1 }, { x: 50, y: 10 }, opts)).toEqual({ ...box, height: 60 });
  });

  it('keeps aspect ratio with shift and grows from center with alt', () => {
    const r = resizeBox(box, { hx: 1, hy: 1 }, { x: 100, y: 0 }, { keepAspect: true, fromCenter: false });
    expect(r.width / r.height).toBeCloseTo(2);
    const c = resizeBox(box, { hx: 1, hy: 0 }, { x: 10, y: 0 }, { keepAspect: false, fromCenter: true });
    expect(c).toEqual({ x: -10, y: 0, width: 120, height: 50, rotation: 0 });
  });

  it('resizes in the rotated frame, anchoring the opposite corner', () => {
    const rotated = { x: 0, y: 0, width: 100, height: 100, rotation: 90 };
    // With 90° rotation, local +x points down in world space.
    const r = resizeBox(rotated, { hx: 1, hy: 0 }, { x: 0, y: 50 }, opts);
    expect(r.width).toBeCloseTo(150);
    const before = corners(rotated)[0]!; // local top-left is the fixed side
    const after = corners(r)[0]!;
    close(after.x, before.x);
    close(after.y, before.y);
  });
});

describe('element transforms', () => {
  it('moves the selected elements', () => {
    const a = rect(0, 0);
    const b = rect(200, 0);
    const s = sectionWith(a, b);
    moveParts(s, ([a.id]).map((id) => ({ id, phase: 'home' as const })), 10, 5);
    expect([a.x, a.y, b.x]).toEqual([10, 5, 200]);
  });

  it('scales a multi-selection from its bounds', () => {
    const a = rect(0, 0, 100, 100);
    const b = rect(100, 0, 100, 100);
    const s = sectionWith(a, b);
    scaleElements(s, [a.id, b.id], { x: 0, y: 0, width: 200, height: 100 }, { x: 0, y: 0, width: 400, height: 100 });
    expect([a.x, a.width, b.x, b.width]).toEqual([0, 200, 200, 200]);
  });

  it('rotates a selection around a pivot', () => {
    const a = rect(100, -50, 100, 100); // center (150, 0)
    const s = sectionWith(a);
    rotateElements(s, [a.id], { x: 0, y: 0 }, 90);
    close(a.x + 50, 0);
    close(a.y + 50, 150);
    expect(a.rotation).toBe(90);
  });

});

describe('section operations', () => {
  it('changes z-order keeping relative order', () => {
    const [a, b, c] = [rect(0, 0, 1, 1, 'a'), rect(0, 0, 1, 1, 'b'), rect(0, 0, 1, 1, 'c')];
    const s = sectionWith(a!, b!, c!);
    reorderZ(s, [a!.id], 'forward');
    expect(names(s)).toEqual(['b', 'a', 'c']);
    reorderZ(s, [a!.id, b!.id], 'front');
    expect(names(s)).toEqual(['c', 'b', 'a']);
    reorderZ(s, [a!.id], 'back');
    expect(names(s)).toEqual(['a', 'c', 'b']);
  });

  it('moves elements into another section, shifting y', () => {
    const a = rect(10, 950);
    const from = sectionWith(a, rect(0, 0));
    const to = sectionWith();
    transferElements(from, to, [a.id], -900);
    expect(from.elements).toHaveLength(1);
    expect(to.elements[0]).toMatchObject({ id: a.id, x: 10, y: 50 });
  });
});

describe('snapping', () => {
  it('snaps a moving box to the section center and other elements', () => {
    const other = rect(1000, 300, 100, 100);
    const s = sectionWith(other);
    const targets = snapTargets(s, []);
    // Box centered 3 px left of the page center → snaps right by 3.
    const r = snapBox({ x: 617, y: 50, width: 200, height: 10 }, targets, 6);
    expect(r.dx).toBe(3);
    expect(r.xs).toContain(720);
    // Top edge 4 px below the other element's top → snaps up.
    expect(snapBox({ x: 0, y: 304, width: 10, height: 10 }, targets, 6).dy).toBe(-4);
  });

  it('does not snap beyond the threshold and ignores excluded elements', () => {
    const a = rect(500, 500, 100, 100);
    const s = sectionWith(a);
    const r = snapBox({ x: 503, y: 503, width: 100, height: 100 }, snapTargets(s, [a.id]), 2);
    expect([r.dx, r.dy]).toEqual([0, 0]);
  });

  it('offers screen lines inside tall sections', () => {
    const s = sectionWith();
    s.height = 2;
    expect(snapTargets(s, []).ys).toEqual(expect.arrayContaining([0, 450, 900, 1350, 1800]));
    expect(snapValue(896, snapTargets(s, []).ys, 6).value).toBe(900);
  });
});
