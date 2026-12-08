import { describe, expect, it } from 'vitest';
import { createEllipse, createProject, createRect, createSection, createText, type Project } from '@mg/schema';
import { computeLayout, createPageView, ELEMENT_ID_ATTR, GHOST_ATTR, GHOST_OPACITY } from '../src';

function project(): Project {
  const p = createProject('T');
  p.sections[0]!.elements.push(createRect({ x: 10, y: 20, width: 100, height: 50, radius: 12 }));
  p.sections.push(createSection('Two', { height: 2, background: '#ff0000' }));
  p.sections[1]!.elements.push(createEllipse(), createText({ text: 'Hello', role: 'h1' }));
  return p;
}

describe('computeLayout', () => {
  it('fits one design screen into the viewport and makes a screen one viewport tall', () => {
    expect(computeLayout(1440, 900)).toEqual({ scale: 1, screen: 900 });
    expect(computeLayout(2880, 900)).toEqual({ scale: 1, screen: 900 });
    expect(computeLayout(720, 900)).toEqual({ scale: 0.5, screen: 900 });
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

  it('draws posed elements in their start pose', () => {
    const view = createPageView(document.createElement('div'));
    const p = project();
    const rect = p.sections[0]!.elements[0]!;
    rect.move = { start: { dx: -100, dy: 50, scale: 0.5, rotate: 0, opacity: 1, color: '#000000' }, from: 0, to: 1 };
    view.update(p, { posedIds: new Set([rect.id]) });
    const node = view.elementNode(rect.id)!;
    expect(node.style.transform).toBe('translate(-100px, 50px) scale(0.5)');
    view.update(structuredClone(p));
    expect(node.style.transform).toBe('');
  });

  it('draws a translucent start-pose ghost behind everything, and removes it again', () => {
    const view = createPageView(document.createElement('div'));
    const p = project();
    const rect = p.sections[0]!.elements[0]!;
    rect.move = { start: { dx: -100, dy: 0, scale: 1, rotate: 0, opacity: 0, color: null }, from: 0, to: 1 };
    view.update(p, { ghostIds: new Set([rect.id]) });
    const stage = view.stageNode(p.sections[0]!.id)!;
    const ghost = stage.firstElementChild as HTMLElement;
    expect(ghost.getAttribute(GHOST_ATTR)).toBe(rect.id);
    expect(ghost.hasAttribute(ELEMENT_ID_ATTR)).toBe(false);
    expect(ghost.style.transform).toMatch(/^translate\(-100px(, 0px)?\)$/);
    // Visible even though the start pose itself is transparent.
    expect(ghost.style.opacity).toBe(String(GHOST_OPACITY));
    expect(view.elementNode(rect.id)!.style.transform).toBe('');
    view.update(structuredClone(p));
    expect(stage.querySelector(`[${GHOST_ATTR}]`)).toBeNull();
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
