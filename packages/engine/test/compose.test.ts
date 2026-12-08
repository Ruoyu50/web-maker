import { describe, expect, it } from 'vitest';
import { createEllipse, createText, type Element } from '@mg/schema';
import { composeVisual, mixColor, REST, RISE_DISTANCE, START_POSE } from '../src';

function ball(): Element {
  const el = createEllipse({ x: 0, y: 0, width: 100, height: 100 });
  el.move = { start: { dx: -300, dy: 120, scale: 2, rotate: 90, opacity: 0.5, color: '#000000' }, from: 0, to: 2 };
  return el;
}

describe('composeVisual', () => {
  it('is the normal pose at rest', () => {
    expect(composeVisual(ball(), REST)).toEqual({ transform: '', opacity: 1, color: '#FF5A1F' });
  });

  it('interpolates a move from the start pose', () => {
    const v0 = composeVisual(ball(), START_POSE);
    expect(v0.transform).toBe('translate(-300px, 120px) rotate(90deg) scale(2)');
    expect(v0.opacity).toBe(0.5);
    expect(v0.color).toBe('#000000');
    const half = composeVisual(ball(), { move: 0.5, appear: 1, parallax: 0, out: 0 });
    expect(half.transform).toBe('translate(-150px, 60px) rotate(45deg) scale(1.5)');
    expect(half.opacity).toBe(0.75);
  });

  it('combines appear, move and parallax in one transform', () => {
    const el = createText({ text: 'Hi' });
    el.appear = { type: 'rise', stagger: false, fadeOut: null };
    const v = composeVisual(el, { move: 1, appear: 0, parallax: -20, out: 0 });
    expect(v.transform).toBe(`translate(0px, ${RISE_DISTANCE - 20}px)`);
    expect(v.opacity).toBe(0);
  });

  it('fades out on top of everything else', () => {
    const el = ball();
    el.appear = { type: 'fade', stagger: false, fadeOut: 1 };
    expect(composeVisual(el, { move: 1, appear: 1, parallax: 0, out: 0.25 }).opacity).toBe(0.75);
    expect(composeVisual(el, { move: 0, appear: 0.5, parallax: 0, out: 0.5 }).opacity).toBe(0.125);
    expect(composeVisual(el, { ...REST, out: 1 }, true).opacity).toBe(0);
  });

  it('with reduced motion keeps only fades (and color)', () => {
    const el = ball();
    el.appear = { type: 'pop', stagger: false, fadeOut: null };
    const v = composeVisual(el, { move: 0, appear: 0.5, parallax: 40, out: 0 }, true);
    expect(v.transform).toBe('');
    expect(v.opacity).toBe(0.25);
    expect(v.color).toBe('#000000');
  });
});

describe('mixColor', () => {
  it('mixes hex colors and switches others halfway', () => {
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('rgb(128, 128, 128)');
    expect(mixColor('#000', '#fff', 1)).toBe('#fff');
    expect(mixColor('red', 'blue', 0.4)).toBe('red');
  });
});
