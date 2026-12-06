import { describe, expect, it } from 'vitest';
import { createProject, createTrack } from '@mg/schema';
import { alignElements, distributeElements } from '../src/model/align';
import { copyElements, pasteElements } from '../src/model/clipboard';
import { deleteElements, normalizeGroups } from '../src/model/sectionOps';
import { groupElements, moveInTree, reorderZ, ungroupElements } from '../src/model/structure';
import { grouped, names, rect, sectionWith } from './helpers';

describe('z-order', () => {
  const setup = () => {
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((n) => rect(0, 0, 10, 10, n));
    return { s: sectionWith(a!, b!, c!, d!), a: a!, b: b!, c: c!, d: d! };
  };

  it('brings forward / sends backward by one', () => {
    const { s, b } = setup();
    reorderZ(s, [b.id], 'forward');
    expect(names(s)).toEqual(['a', 'c', 'b', 'd']);
    reorderZ(s, [b.id], 'backward');
    reorderZ(s, [b.id], 'backward');
    expect(names(s)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('brings to front / sends to back, keeping relative order', () => {
    const { s, a, c } = setup();
    reorderZ(s, [a.id, c.id], 'front');
    expect(names(s)).toEqual(['b', 'd', 'a', 'c']);
    reorderZ(s, [c.id], 'back');
    expect(names(s)).toEqual(['c', 'b', 'd', 'a']);
  });

  it('reorders only among siblings', () => {
    const { s, a, b, c } = setup();
    const g = grouped(s, [a, b]);
    reorderZ(s, [a.id], 'front');
    expect(names(s, g.id)).toEqual(['b', 'a']);
    expect(names(s)).toEqual(['Group', 'c', 'd']);
    void c;
  });
});

describe('group / ungroup', () => {
  it('groups into the front-most item’s slot and derives the box', () => {
    const a = rect(0, 0, 10, 10, 'a');
    const b = rect(50, 50, 10, 10, 'b');
    const c = rect(0, 0, 10, 10, 'c');
    const s = sectionWith(a, b, c);
    const id = groupElements(s, [a.id, b.id])!;
    const g = s.elements.find((e) => e.id === id)!;
    expect(names(s)).toEqual(['Group 1', 'c']);
    expect(names(s, id)).toEqual(['a', 'b']);
    expect(g).toMatchObject({ x: 0, y: 0, width: 60, height: 60 });
  });

  it('ungroups back into the same z-slot', () => {
    const a = rect(0, 0, 10, 10, 'a');
    const b = rect(0, 0, 10, 10, 'b');
    const c = rect(0, 0, 10, 10, 'c');
    const s = sectionWith(c, a, b);
    const id = groupElements(s, [a.id, b.id])!;
    reorderZ(s, [id], 'back');
    const released = ungroupElements(s, [id]);
    expect(released).toEqual([a.id, b.id]);
    expect(names(s)).toEqual(['a', 'b', 'c']);
    expect(s.elements.some((e) => e.type === 'group')).toBe(false);
  });

  it('deleting the last child removes the empty group', () => {
    const a = rect(0, 0);
    const s = sectionWith(a);
    grouped(s, [a]);
    deleteElements(s, [a.id]);
    expect(s.elements).toEqual([]);
  });
});

describe('layer tree drops', () => {
  it('moves into a group and back out', () => {
    const a = rect(0, 0, 10, 10, 'a');
    const b = rect(0, 0, 10, 10, 'b');
    const c = rect(0, 0, 10, 10, 'c');
    const s = sectionWith(a, b, c);
    const g = grouped(s, [a]);
    normalizeGroups(s);
    expect(moveInTree(s, [c.id], g.id, 'inside')).toBe(true);
    expect(names(s, g.id)).toEqual(['a', 'c']);
    expect(moveInTree(s, [c.id], b.id, 'above')).toBe(true);
    expect(names(s)).toEqual(['Group', 'b', 'c']);
  });

  it('refuses to drop a group into itself or its descendants', () => {
    const a = rect(0, 0);
    const s = sectionWith(a);
    const g = grouped(s, [a]);
    expect(moveInTree(s, [g.id], a.id, 'above')).toBe(false);
  });
});

describe('align / distribute', () => {
  it('aligns multiple items to the selection bounds', () => {
    const a = rect(0, 0, 10, 10);
    const b = rect(50, 30, 20, 20);
    const s = sectionWith(a, b);
    alignElements(s, [a.id, b.id], 'right');
    expect([a.x, b.x]).toEqual([60, 50]);
    alignElements(s, [a.id, b.id], 'vcenter');
    expect([a.y + 5, b.y + 10]).toEqual([25, 25]);
  });

  it('aligns a single item to the stage', () => {
    const a = rect(10, 10, 100, 100);
    const s = sectionWith(a);
    alignElements(s, [a.id], 'hcenter');
    expect(a.x).toBe((1920 - 100) / 2);
  });

  it('distributes equal gaps', () => {
    const a = rect(0, 0, 10, 10);
    const b = rect(15, 0, 30, 10);
    const c = rect(90, 0, 10, 10);
    const s = sectionWith(a, b, c);
    distributeElements(s, [c.id, a.id, b.id], 'horizontal');
    // span 100, widths 50 → gaps of 25
    expect([a.x, b.x, c.x]).toEqual([0, 35, 90]);
  });
});

describe('copy / paste', () => {
  it('pastes a group with fresh ids, remapped parents, offset and copied tracks', () => {
    const project = createProject();
    const s = project.sections[0]!;
    const a = rect(0, 0);
    a.tracks.push(createTrack('in', project.defaultFeelId));
    s.elements.push(a);
    const g = grouped(s, [a]);
    normalizeGroups(s);

    const payload = copyElements(project, s, [g.id])!;
    const roots = pasteElements(project, s, payload, { dx: 20, dy: 20 });
    expect(roots).toHaveLength(1);
    expect(s.elements).toHaveLength(4);
    const newGroup = s.elements.find((e) => e.id === roots[0])!;
    const newChild = s.elements.find((e) => e.parentId === newGroup.id)!;
    expect(newGroup.id).not.toBe(g.id);
    expect(newChild.x).toBe(20);
    expect(newChild.tracks[0]!.id).not.toBe(a.tracks[0]!.id);
  });

  it('pasting a child whose group is gone lands at the top level', () => {
    const project = createProject();
    const s = project.sections[0]!;
    const a = rect(0, 0);
    s.elements.push(a);
    const g = grouped(s, [a]);
    const payload = copyElements(project, s, [a.id])!;
    deleteElements(s, [g.id]);
    const [id] = pasteElements(project, s, payload, { dx: 0, dy: 0 });
    expect(s.elements.find((e) => e.id === id)!.parentId).toBeNull();
  });
});
