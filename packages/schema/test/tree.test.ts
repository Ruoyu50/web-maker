import { describe, expect, it } from 'vitest';
import {
  ancestorsOf,
  childrenOf,
  createGroup,
  createRect,
  createSection,
  descendantsOf,
  isEffectivelyLocked,
  resolveColor,
  resolveFeel,
  resolveFont,
  topmostIds,
  createProject,
  defaultTokens,
} from '../src';

function nested() {
  const s = createSection();
  const outer = createGroup({ name: 'outer' });
  const inner = createGroup({ name: 'inner' });
  const a = createRect({ name: 'a' });
  const b = createRect({ name: 'b' });
  const c = createRect({ name: 'c' });
  inner.parentId = outer.id;
  a.parentId = inner.id;
  b.parentId = outer.id;
  s.elements.push(outer, inner, a, b, c);
  return { s, outer, inner, a, b, c };
}

describe('tree helpers', () => {
  it('lists children in z-order and descendants depth-first', () => {
    const { s, outer, inner, a, b, c } = nested();
    expect(childrenOf(s, null).map((e) => e.id)).toEqual([outer.id, c.id]);
    expect(descendantsOf(s, outer.id).map((e) => e.id)).toEqual([inner.id, a.id, b.id]);
    expect(ancestorsOf(s, a.id).map((e) => e.id)).toEqual([inner.id, outer.id]);
  });

  it('drops ids whose ancestor is also selected', () => {
    const { s, outer, a, c } = nested();
    expect(topmostIds(s, [a.id, outer.id, c.id])).toEqual([outer.id, c.id]);
  });

  it('inherits lock state from ancestors', () => {
    const { s, outer, a } = nested();
    outer.locked = true;
    expect(isEffectivelyLocked(s, a)).toBe(true);
  });
});

describe('resolvers', () => {
  const tokens = defaultTokens();
  it('resolves color and font tokens', () => {
    expect(resolveColor('#fff', tokens)).toBe('#fff');
    expect(resolveColor({ token: 'color-accent' }, tokens)).toBe('#ff4d2e');
    expect(resolveColor({ token: 'missing' }, tokens)).toBe('transparent');
    expect(resolveFont({ token: 'font-body' }, tokens)).toBe('Inter, system-ui, -apple-system, sans-serif');
  });

  it('resolves feel presets and custom feels', () => {
    const p = createProject();
    expect(resolveFeel({ kind: 'preset', presetId: 'feel-heavy' }, p).duration).toBe(1);
    expect(resolveFeel({ kind: 'custom', duration: 2, ease: 'none', extra: {} }, p)).toEqual({
      duration: 2,
      ease: 'none',
      extra: {},
    });
  });
});
