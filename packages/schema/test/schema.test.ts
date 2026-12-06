import { describe, expect, it } from 'vitest';
import {
  ProjectSchema,
  createEllipse,
  createGroup,
  createProject,
  createRect,
  createText,
  createTrack,
  createImage,
  FEEL_IDS,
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
  kind: 'image',
  mime: 'image/png',
  dataUrl: 'data:image/png;base64,AAAA',
  width: 10,
  height: 10,
  bytes: 4,
};

describe('defaults', () => {
  it('creates a valid empty project with one 16:9 section', () => {
    const p = createProject('Hello');
    expect(ProjectSchema.parse(p)).toEqual(p);
    expect(p.sections).toHaveLength(1);
    expect(p.sections[0]!.stage).toEqual({ width: 1920, height: 1080 });
    expect(p.feels.map((f) => f.name)).toEqual(['Light', 'Heavy', 'Bouncy', 'Smooth']);
  });

  it('creates elements with no animation tracks', () => {
    for (const el of [createRect(), createEllipse(), createText(), createGroup(), createImage(asset)]) {
      expect(el.tracks).toEqual([]);
    }
  });

  it('validates a project containing every element type and a track', () => {
    const p = projectWith((p) => {
      const g = createGroup();
      const r = createRect();
      r.parentId = g.id;
      r.tracks.push(createTrack('in', p.defaultFeelId));
      p.assets.push(asset);
      p.sections[0]!.elements.push(g, r, createEllipse(), createText(), createImage(asset));
    });
    expect(ProjectSchema.safeParse(p).success).toBe(true);
  });

  it('round-trips through JSON', () => {
    const p = projectWith((p) => p.sections[0]!.elements.push(createRect({ x: 5, y: 6 })));
    expect(ProjectSchema.parse(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});

describe('track defaults', () => {
  it('in tracks follow the previous element with the default feel', () => {
    const t = createTrack('in', FEEL_IDS.smooth);
    expect(t.timing).toEqual({ mode: 'afterPrevious', offset: 0 });
    expect(t.feel).toEqual({ kind: 'preset', presetId: FEEL_IDS.smooth });
    expect(t.trigger).toEqual({ type: 'section' });
  });

  it('out tracks default to leaving when the next element enters', () => {
    expect(createTrack('out', FEEL_IDS.smooth).timing.mode).toBe('withNextIn');
  });
});

describe('integrity', () => {
  const messages = (p: Project) => {
    const r = ProjectSchema.safeParse(p);
    return r.success ? [] : r.error.issues.map((i) => i.message);
  };

  it('rejects duplicate element ids', () => {
    const p = projectWith((p) => {
      const a = createRect();
      p.sections[0]!.elements.push(a, { ...createRect(), id: a.id });
    });
    expect(messages(p).some((m) => m.includes('Duplicate id'))).toBe(true);
  });

  it('rejects a parent that is not a group', () => {
    const p = projectWith((p) => {
      const a = createRect();
      const b = createRect();
      b.parentId = a.id;
      p.sections[0]!.elements.push(a, b);
    });
    expect(messages(p)).toContain('Parent must be a group');
  });

  it('rejects parent cycles', () => {
    const p = projectWith((p) => {
      const a = createGroup();
      const b = createGroup();
      a.parentId = b.id;
      b.parentId = a.id;
      p.sections[0]!.elements.push(a, b);
    });
    expect(messages(p)).toContain('Parent cycle');
  });

  it('rejects unknown feel presets, assets and tokens', () => {
    const p = projectWith((p) => {
      const r = createRect();
      r.style.fill = { token: 'nope' };
      const t = createTrack('in', 'missing-feel');
      r.tracks.push(t);
      p.sections[0]!.elements.push(r, createImage(asset));
    });
    const m = messages(p);
    expect(m.some((x) => x.includes('Unknown feel preset'))).toBe(true);
    expect(m.some((x) => x.includes('Unknown color token'))).toBe(true);
    expect(m.some((x) => x.includes('Unknown asset'))).toBe(true);
  });

  it('rejects out-of-range values', () => {
    const p = projectWith((p) => p.sections[0]!.elements.push({ ...createRect(), opacity: 2 }));
    expect(ProjectSchema.safeParse(p).success).toBe(false);
  });
});
