import { beforeEach, describe, expect, it } from 'vitest';
import {
  createGroup,
  createProject,
  createRect,
  createText,
  createImage,
  type Asset,
  type Project,
  type Section,
} from '@mg/schema';
import { createStageRenderer } from '../src';

let host: HTMLElement;
let project: Project;
let section: Section;

const ctx = () => ({ tokens: project.tokens, assets: project.assets });

beforeEach(() => {
  document.body.innerHTML = '';
  host = document.createElement('div');
  document.body.appendChild(host);
  project = createProject();
  section = project.sections[0]!;
});

describe('createStageRenderer', () => {
  it('renders a stage at section size with elements in z-order', () => {
    const a = createRect({ x: 10, y: 20, width: 30, height: 40 });
    const b = createText({ text: 'Hi' });
    section.elements.push(a, b);
    const r = createStageRenderer(host, 'player');
    r.update(section, ctx());

    expect(r.stage.style.width).toBe('1920px');
    const ids = Array.from(r.stage.children).map((c) => c.getAttribute('data-el-id'));
    expect(ids).toEqual([a.id, b.id]);
    const node = r.getNode(a.id)!;
    expect(node.style.left).toBe('10px');
    expect(node.style.height).toBe('40px');
    expect(node.style.background).toContain('217'); // #d9d9d9
    expect(r.getNode(b.id)!.textContent).toBe('Hi');
  });

  it('nests group children and positions them relative to the group', () => {
    const g = createGroup({ x: 100, y: 100, width: 50, height: 50 });
    const child = createRect({ x: 120, y: 130 });
    child.parentId = g.id;
    section.elements.push(g, child);
    const r = createStageRenderer(host, 'editor');
    r.update(section, ctx());

    const childNode = r.getNode(child.id)!;
    expect(childNode.parentElement).toBe(r.getNode(g.id));
    expect(childNode.style.left).toBe('20px');
    expect(childNode.style.top).toBe('30px');
  });

  it('reuses nodes across updates and follows reordering and removal', () => {
    const a = createRect();
    const b = createRect();
    section.elements.push(a, b);
    const r = createStageRenderer(host, 'editor');
    r.update(section, ctx());
    const nodeA = r.getNode(a.id);

    section.elements = [b, { ...a, x: 99 }];
    r.update(section, ctx());
    expect(r.getNode(a.id)).toBe(nodeA);
    expect(nodeA!.style.left).toBe('99px');
    expect(r.stage.lastElementChild).toBe(nodeA);

    section.elements = [b];
    r.update(section, ctx());
    expect(r.getNode(a.id)).toBeUndefined();
    expect(r.stage.children).toHaveLength(1);
  });

  it('omits hidden elements (and their children) in player mode, hides them in editor mode', () => {
    const g = createGroup();
    g.hidden = true;
    const child = createRect();
    child.parentId = g.id;
    section.elements.push(g, child);

    const player = createStageRenderer(host, 'player');
    player.update(section, ctx());
    expect(player.stage.children).toHaveLength(0);

    const editor = createStageRenderer(host, 'editor');
    editor.update(section, ctx());
    expect(editor.getNode(g.id)!.style.display).toBe('none');
  });

  it('makes locked elements ignore the pointer in the editor only', () => {
    const a = { ...createRect(), locked: true };
    section.elements.push(a);
    const editor = createStageRenderer(host, 'editor');
    editor.update(section, ctx());
    expect(editor.getNode(a.id)!.style.pointerEvents).toBe('none');
  });

  it('renders images from inline assets with alt text', () => {
    const asset: Asset = {
      id: 'img1',
      name: 'pic',
      kind: 'image',
      mime: 'image/png',
      dataUrl: 'data:image/png;base64,AAAA',
      width: 4,
      height: 4,
      bytes: 3,
    };
    project.assets.push(asset);
    const img = { ...createImage(asset), alt: 'A cat' };
    section.elements.push(img);
    const r = createStageRenderer(host, 'player');
    r.update(section, ctx());
    const tag = r.getNode(img.id)!.querySelector('img')!;
    expect(tag.getAttribute('src')).toBe(asset.dataUrl);
    expect(tag.alt).toBe('A cat');
  });

  it('resolves color tokens', () => {
    const a = createRect();
    a.style.fill = { token: 'color-accent' };
    section.elements.push(a);
    const r = createStageRenderer(host, 'player');
    r.update(section, ctx());
    expect(r.getNode(a.id)!.style.background).toMatch(/255, 77, 46|#ff4d2e/);
  });
});
