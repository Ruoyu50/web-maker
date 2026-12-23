import { describe, expect, it } from 'vitest';
import { createEllipse, createProject, createRect, createSection, createText, type Project } from '@mg/schema';
import { computeLayout, createPageView, ELEMENT_ID_ATTR, GHOST_ATTR, GHOST_PHASE_ATTR, ghostOpacity } from '../src';

function project(): Project {
  const p = createProject('T');
  p.sections[0]!.elements.push(createRect({ x: 10, y: 20, width: 100, height: 50, radius: 12 }));
  p.sections.push(createSection('Two', { height: 2, background: '#ff0000' }));
  p.sections[1]!.elements.push(createEllipse(), createText({ text: 'Hello', role: 'h1' }));
  return p;
}

describe('computeLayout', () => {
  it('fits one design screen into the viewport and makes a screen one viewport tall', () => {
    expect(computeLayout(1440, 900)).toEqual({ scale: 1, screen: 900, marginX: 0, marginY: 0 });
    expect(computeLayout(2880, 900)).toEqual({ scale: 1, screen: 900, marginX: 0, marginY: 0 });
    expect(computeLayout(720, 900)).toEqual({ scale: 0.5, screen: 900, marginX: 0, marginY: 0 });
  });

  it('with a pasteboard draws exactly the page, centered, with at least that much space around it', () => {
    expect(computeLayout(1000, 900, { x: 280, y: 110 })).toEqual({ scale: 0.5, screen: 450, marginX: 140, marginY: 225 });
    expect(computeLayout(2000, 560, { x: 280, y: 110 })).toEqual({ scale: 0.5, screen: 450, marginX: 640, marginY: 55 });
  });
});

describe('createPageView', () => {
  it('stacks sections in order with heights in screens', () => {
    const host = document.createElement('div');
    const view = createPageView(host);
    const p = project();
    view.update(p);
    const nodes = [...view.root.children] as HTMLElement[];
    expect(nodes.map((n) => n.dataset.mgSection)).toEqual(p.sections.map((s) => s.id));
    expect(nodes[1]!.style.height).toBe('calc(var(--mg-vh) * 2)');
    expect(view.stageNode(p.sections[1]!.id)!.style.height).toBe('1800px');
  });

  it('a pinned section is a tall wrapper around a one-screen sticky frame', () => {
    const view = createPageView(document.createElement('div'));
    const p = project();
    Object.assign(p.sections[1]!, { pin: 2 });
    view.update(p);
    const id = p.sections[1]!.id;
    const frame = view.stageNode(id)!.parentElement!;
    expect(view.sectionNode(id)!.style.height).toBe('calc(var(--mg-vh) * 3)');
    expect(frame.style.height).toBe('calc(var(--mg-vh) * 1)');
    expect(frame.classList.contains('mg-frame--pinned')).toBe(true);
    expect(view.stageNode(id)!.style.height).toBe('900px');
    // Unpinning drops the sticky class again.
    Object.assign(p.sections[1]!, { pin: 0 });
    view.update(structuredClone(p));
    expect(frame.classList.contains('mg-frame--pinned')).toBe(false);
  });

  it('draws translucent ghosts over the section where an element enters from and leaves to, and removes them', () => {
    const view = createPageView(document.createElement('div'));
    const p = project();
    const rect = p.sections[0]!.elements[0]!;
    const pose = { dy: 0, scale: 1, rotate: 0, color: null };
    rect.enter = { pose: { ...pose, dx: -100, opacity: 0 }, from: 0, to: 0.5, clearWindow: true };
    rect.leave = { pose: { ...pose, dx: 300, opacity: 1 }, from: 0.5, to: 1, clearWindow: true };
    p.sections[0]!.pin = 1;
    view.update(p, { ghostIds: new Set([rect.id]) });
    const section = view.sectionNode(p.sections[0]!.id)!;
    const ghosts = [...section.querySelectorAll<HTMLElement>(`[${GHOST_ATTR}]`)];
    expect(ghosts.map((g) => g.getAttribute(GHOST_PHASE_ATTR))).toEqual(['enter', 'leave']);
    expect(ghosts.map((g) => g.style.transform)).toEqual([expect.stringMatching(/^translate\(-100px/), expect.stringMatching(/^translate\(300px/)]);
    // See-through, but visible even where the element itself is transparent.
    expect(ghosts.map((g) => Number(g.style.opacity))).toEqual([ghostOpacity(0), ghostOpacity(1)]);
    expect(ghostOpacity(0)).toBeGreaterThan(0.1);
    expect(ghosts[0]!.hasAttribute(ELEMENT_ID_ATTR)).toBe(false);
    // They pin along with the section, outside the page's own (clipped) frame.
    expect(ghosts[0]!.closest('.mg-frame')!.classList.contains('mg-frame--pinned')).toBe(true);
    expect(view.stageNode(p.sections[0]!.id)!.contains(ghosts[0]!)).toBe(false);
    expect(view.elementNode(rect.id)!.style.transform).toBe('');
    view.update(structuredClone(p));
    expect(section.children).toHaveLength(1);
  });

  it('renders element geometry and style, and patches nodes in place', () => {
    const host = document.createElement('div');
    const view = createPageView(host);
    const p = project();
    view.update(p);
    const rect = p.sections[0]!.elements[0]!;
    const node = view.elementNode(rect.id)!;
    expect(node.style.left).toBe('10px');
    expect(node.style.borderRadius).toBe('12px');
    const text = p.sections[1]!.elements[1]!;
    expect(view.elementNode(text.id)!.textContent).toBe('Hello');
    expect(view.elementNode(text.id)!.style.fontSize).toBe(`${p.type.h1.size}px`);

    const moved = structuredClone(p);
    moved.sections[0]!.elements[0]!.x = 300;
    view.update(moved);
    expect(view.elementNode(rect.id)).toBe(node);
    expect(node.style.left).toBe('300px');
  });

  it('removes deleted sections and elements, and reorders', () => {
    const host = document.createElement('div');
    const view = createPageView(host);
    const p = project();
    view.update(p);
    const next = structuredClone(p);
    next.sections.reverse();
    next.sections[0]!.elements.pop();
    view.update(next);
    expect([...view.root.children].map((n) => (n as HTMLElement).dataset.mgSection)).toEqual(next.sections.map((s) => s.id));
    expect(view.elementNode(p.sections[1]!.elements[1]!.id)).toBeUndefined();
  });

  it('exposes the viewport as CSS variables', () => {
    const view = createPageView(document.createElement('div'));
    view.setViewport(720, 800);
    expect(view.root.style.getPropertyValue('--mg-vh')).toBe('800px');
    expect(view.root.style.getPropertyValue('--mg-s')).toBe('0.5');
  });
});
