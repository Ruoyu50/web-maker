import { describe, expect, it } from 'vitest';
import { createEllipse, createProject, createText, leaveEase, scrubEase } from '@mg/schema';
import { appearPoint, buildExportHtml, computeLayout, PAGE_CSS, PROJECT_DATA_ID, windowShift } from '../src';

describe('buildExportHtml', () => {
  it('inlines the page CSS, the data and the runtime, and nothing can close a tag early', () => {
    const p = createProject('Balls & <friends>');
    p.sections[0]!.elements.push(createText({ text: '</script><script>alert(1)</script>' }));
    const html = buildExportHtml(p, 'console.log("</script>")');

    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<title>Balls &amp; &lt;friends&gt;</title>');
    expect(html).toContain(PAGE_CSS);
    // Exactly the two script elements we wrote: the data and the runtime.
    expect(html.match(/<script/g)).toHaveLength(2);
    expect(html.match(/<\/script>/g)).toHaveLength(2);
    expect(html).not.toMatch(/src=|href=/);

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const data = JSON.parse(doc.getElementById(PROJECT_DATA_ID)!.textContent!);
    expect(data).toEqual(p);
  });
});

describe('appearPoint', () => {
  it('is where the element top crosses 90% of the window, in screens into its section', () => {
    const layout = computeLayout(1440, 900);
    expect(appearPoint({ height: 1, pin: 0 }, { y: 0, height: 100 }, layout)).toBeCloseTo(-0.9);
    expect(appearPoint({ height: 2, pin: 0 }, { y: 1350, height: 100 }, layout)).toBeCloseTo(0.6);
    expect(appearPoint({ height: 1, pin: 3 }, { y: 450, height: 100 }, layout)).toBeCloseTo(-0.4);
  });
});

describe('scrubEase', () => {
  it('replaces overshooting eases for scrubbed moves', () => {
    expect(scrubEase('back.out(1.7)')).toBe('power2.out');
    expect(scrubEase('elastic.out(1,0.5)')).toBe('power2.out');
    expect(scrubEase('power3.inOut')).toBe('power3.inOut');
  });
});

describe('leaveEase', () => {
  it('is the reverse of the ease Enter uses', () => {
    expect(leaveEase('power2.out')).toBe('power2.in');
    expect(leaveEase('back.out(1.7)')).toBe('power2.in');
    expect(leaveEase('power3.inOut')).toBe('power3.inOut');
    expect(leaveEase('linear')).toBe('linear');
  });
});

describe('windowShift', () => {
  const section = { height: 1, pin: 2 };
  const el = createEllipse({ x: 600, y: 300, width: 200, height: 200 });
  const move = (dx: number, dy: number, clearWindow = true) => ({
    pose: { dx, dy, scale: 1, rotate: 0, opacity: 1, color: null }, from: 0, to: 1, clearWindow,
  });
  const wide = computeLayout(1840, 900); // 200 px of background on each side of the page

  it('pushes a pose outside the page out of a wider or taller window', () => {
    expect(windowShift(section, el, move(-840, 0), wide, 1840)).toEqual({ x: -200, y: 0 });
    expect(windowShift(section, el, move(840, 0), wide, 1840)).toEqual({ x: 200, y: 0 });
    expect(windowShift(section, el, move(0, -600), computeLayout(1440, 1100), 1440)).toEqual({ x: 0, y: -100 });
  });

  it('leaves alone poses on the page, windows of the page’s shape, and moves from older pages', () => {
    expect(windowShift(section, el, move(-750, 0), wide, 1840)).toEqual({ x: 0, y: 0 });
    expect(windowShift(section, el, move(-840, 0), computeLayout(1440, 900), 1440)).toEqual({ x: 0, y: 0 });
    expect(windowShift(section, el, move(-840, 0, false), wide, 1840)).toEqual({ x: 0, y: 0 });
  });
});
