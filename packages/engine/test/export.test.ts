import { describe, expect, it } from 'vitest';
import { createProject, createText, scrubEase } from '@mg/schema';
import { appearPoint, buildExportHtml, computeLayout, PAGE_CSS, PROJECT_DATA_ID } from '../src';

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
