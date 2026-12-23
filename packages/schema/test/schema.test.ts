import { describe, expect, it } from 'vitest';
import {
  ProjectSchema,
  createEllipse,
  createImage,
  createProject,
  createRect,
  createSection,
  createText,
  neutralPose,
  pageMap,
  sectionScreens,
  stageHeight,
  type Asset,
  type Project,
} from '../src';

function projectWith(mutate: (p: Project) => void): Project {
  const p = createProject('Test');
  mutate(p);
  return p;
}

const asset: Asset = {
  id: 'asset-1',
  name: 'photo',
  mime: 'image/png',
  dataUrl: 'data:image/png;base64,AAAA',
  width: 10,
  height: 10,
  bytes: 4,
};

describe('defaults', () => {
  it('creates a valid project with one one-screen section', () => {
    const p = createProject('Hello');
    expect(ProjectSchema.parse(p)).toEqual(p);
    expect(p.sections).toHaveLength(1);
    expect(p.sections[0]!.height).toBe(1);
    expect(stageHeight(p.sections[0]!)).toBe(900);
    expect(p.palette).toContain('#FF5A1F');
  });

  it('every element factory produces valid elements', () => {
    const p = projectWith((p) => {
      p.assets.push(asset);
      p.sections[0]!.elements.push(createRect(), createEllipse(), createText({ text: 'Hi', role: 'h1' }), createImage(asset));
    });
    expect(ProjectSchema.safeParse(p).success).toBe(true);
  });
});

describe('page map', () => {
  it('a pinned section is one screen of stage plus its pin length of scroll', () => {
    const sections = [
      createSection('Hero'),
      createSection('Pinned', { height: 3, pin: 2 }),
      createSection('Tall', { height: 1.5 }),
    ];
    expect(stageHeight(sections[1]!)).toBe(900);
    expect(sectionScreens(sections[1]!)).toBe(3);
    expect(pageMap(sections)).toEqual({ starts: [0, 1, 4], total: 5.5 });
  });
});

describe('validation', () => {
  it('rejects a project without sections', () => {
    expect(ProjectSchema.safeParse(projectWith((p) => (p.sections = []))).success).toBe(false);
  });

  it('rejects section heights out of range', () => {
    const bad = projectWith((p) => p.sections.push(createSection('Tall', { height: 40 })));
    expect(ProjectSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects duplicate ids', () => {
    const r = createRect();
    const bad = projectWith((p) => p.sections[0]!.elements.push(r, { ...r }));
    const result = ProjectSchema.safeParse(bad);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/Duplicate id/);
  });

  it('rejects a move that ends before it starts', () => {
    const r = createRect();
    r.leave = { pose: neutralPose(), from: 1, to: 0.5, clearWindow: true };
    const bad = projectWith((p) => p.sections[0]!.elements.push(r));
    expect(ProjectSchema.safeParse(bad).success).toBe(false);
    r.leave.to = 2;
    expect(ProjectSchema.safeParse(bad).success).toBe(true);
  });

  it('rejects images pointing at a missing asset', () => {
    const bad = projectWith((p) => p.sections[0]!.elements.push(createImage(asset)));
    expect(ProjectSchema.safeParse(bad).error?.issues[0]?.message).toMatch(/Unknown asset/);
  });
});
