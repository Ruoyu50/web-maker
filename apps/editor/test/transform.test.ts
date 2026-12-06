import { describe, expect, it } from 'vitest';
import { aabb, corners, normalizeAngle } from '../src/model/geometry';
import { normalizeGroups } from '../src/model/sectionOps';
import { moveElements, resizeBox, rotateElements, scaleElements, setElementGeometry } from '../src/model/transform';
import { grouped, rect, sectionWith } from './helpers';

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe('geometry', () => {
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
  it('moving a group moves its descendants and keeps the group box in sync', () => {
    const a = rect(0, 0);
    const b = rect(200, 0);
    const s = sectionWith(a, b);
    const g = grouped(s, [a, b]);
    normalizeGroups(s);
    expect(g).toMatchObject({ x: 0, y: 0, width: 300, height: 100 });
    moveElements(s, [g.id], 10, 5);
    expect([a.x, b.x, g.x, g.y]).toEqual([10, 210, 10, 5]);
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

  it('inspector geometry on a group transforms children', () => {
    const a = rect(0, 0, 100, 100);
    const b = rect(100, 0, 100, 100);
    const s = sectionWith(a, b);
    const g = grouped(s, [a, b]);
    normalizeGroups(s);
    setElementGeometry(s, g.id, 'width', 400);
    expect([a.width, b.x, g.width]).toEqual([200, 200, 400]);
    setElementGeometry(s, g.id, 'x', 50);
    expect([a.x, g.x]).toEqual([50, 50]);
  });
});
