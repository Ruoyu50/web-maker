import { beforeEach, describe, expect, it } from 'vitest';
import { createEllipse, createProject, createSection, defaultFeel, migrateProject, pageMap } from '@mg/schema';
import { defaultFadeOut } from '../src/model/behavior';
import { exportFileName } from '../src/lib/exportName';
import { createSampleProject } from '../src/sample/threeOrangeBalls';
import { deleteSelection, leaveGhosts, nudge, reorderSection, selectParts, setFadingOut, setMoving, setPin, switchPin, undo } from '../src/store/actions';
import { useDocument } from '../src/store/documentStore';
import { useUi } from '../src/store/uiStore';

describe('defaultFadeOut', () => {
  it('is halfway through a pinned stretch, else when the middle reaches the top quarter', () => {
    expect(defaultFadeOut(createEllipse({ y: 600 }), createSection('P', { pin: 2 }), 1)).toBe(1);
    expect(defaultFadeOut(createEllipse({ y: 900, height: 180 }), createSection('N', { height: 2 }), 3)).toBe(0.9);
    expect(defaultFadeOut(createEllipse({ y: 0, height: 100 }), createSection('N'), 0)).toBe(0);
  });
});

describe('exportFileName', () => {
  it('slugs the page name', () => {
    expect(exportFileName('Three Orange Balls')).toBe('three-orange-balls.html');
    expect(exportFileName('  Café / Menü! ')).toBe('cafe-menu.html');
    expect(exportFileName('…')).toBe('page.html');
  });
});

describe('the sample project', () => {
  it('is a valid project: four sections, six screens, the page palette, a pinned gather', () => {
    const p = createSampleProject();
    expect(migrateProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(p.sections.map((s) => s.name)).toEqual(['Hero', 'Gather', 'Bubbles', 'Outro']);
    expect(pageMap(p.sections).total).toBe(6);
    expect(p.palette).toEqual(['#F4F1EA', '#111111', '#FF5A1F', '#D9D4C7']);
    const gather = p.sections[1]!;
    expect(gather.pin).toBe(2);
    expect(gather.elements.filter((e) => e.enter && e.type === 'ellipse')).toHaveLength(3);
    // The caption swap: one fades out halfway, the other fades in from there.
    expect(gather.elements.find((e) => e.appear.fadeOut === 1)).toBeDefined();
    expect(gather.elements.find((e) => e.enter?.from === 1 && e.enter.pose.opacity === 0)).toBeDefined();
    expect(p.sections[2]!.elements.filter((e) => e.appear.type === 'pop' && e.appear.stagger)).toHaveLength(6);
    expect(p.sections[3]!.elements.filter((e) => e.speed !== 1)).toHaveLength(2);
  });

  it('is reproducible, with a fresh id on request', () => {
    expect(createSampleProject()).toEqual(createSampleProject());
    expect(createSampleProject(true).id).not.toBe(createSampleProject().id);
  });
});

describe('editor actions', () => {
  beforeEach(() => {
    const p = createProject();
    p.sections = [createSection('A'), createSection('B'), createSection('C')];
    p.sections[0]!.elements.push(createEllipse({ name: 'Ball' }));
    useDocument.getState().load(p);
    useUi.getState().set({ sectionId: p.sections[0]!.id, selectedIds: [p.sections[0]!.elements[0]!.id], ghosts: [] });
  });

  const names = () => useDocument.getState().project!.sections.map((s) => s.name);
  const section = () => useDocument.getState().project!.sections[0]!;
  const ball = () => useDocument.getState().project!.sections.flatMap((s) => s.elements).find((e) => e.name === 'Ball')!;

  it('reorders sections in one undo step', () => {
    const [a] = useDocument.getState().project!.sections;
    reorderSection(a!.id, 2);
    expect(names()).toEqual(['B', 'C', 'A']);
    undo();
    expect(names()).toEqual(['A', 'B', 'C']);
  });

  it('turning Move on drops an overshooting feel (Bouncy is for Appear only)', () => {
    useDocument.getState().commit((p) => void (p.sections[0]!.elements[0]!.feel = defaultFeel('bouncy')));
    setMoving('enter', true);
    expect(ball().feel.preset).toBe('smooth');
    expect(ball().enter).not.toBeNull();
    expect(ball().leave).toBeNull();
  });

  it('moving an element keeps its Enter where it is; with the ghost selected only the Enter moves', () => {
    setMoving('enter', true);
    const before = ball();
    nudge(10, 0);
    expect(ball().x).toBe(before.x + 10);
    expect(ball().enter!.pose.dx).toBe(before.enter!.pose.dx - 10);
    selectParts(section().id, [{ id: before.id, phase: 'enter' }]);
    nudge(0, 5);
    expect(ball()).toMatchObject({ x: before.x + 10, y: before.y });
    expect(ball().enter!.pose.dy).toBe(5);
    // Delete with the ghost selected turns off Enter; the element stays.
    deleteSelection();
    expect(ball().enter).toBeNull();
    expect(useUi.getState()).toMatchObject({ ghosts: [], selectedIds: [before.id] });
  });

  it('home and ghosts selected together move together; the rest stays', () => {
    setMoving('enter', true);
    setMoving('leave', true);
    const before = ball();
    selectParts(section().id, [{ id: before.id, phase: 'home' }, { id: before.id, phase: 'enter' }]);
    nudge(7, -3);
    expect([ball().x, ball().y]).toEqual([before.x + 7, before.y - 3]);
    expect(ball().enter!.pose).toEqual(before.enter!.pose);
    expect(ball().leave!.pose).toMatchObject({ dx: before.leave!.pose.dx - 7, dy: 3 });
    leaveGhosts();
    expect(useUi.getState()).toMatchObject({ ghosts: [], selectedIds: [before.id] });
  });

  it('switching the pin off and on brings back its length, the height and all times, one undo step each', () => {
    setMoving('enter', true);
    setMoving('leave', true);
    useDocument.getState().commit((p) => void (p.sections[0]!.height = 2.5));
    const loose = { ...section(), elements: [ball()] };
    switchPin(section().id);
    setPin(section().id, () => 3);
    useDocument.getState().commit((p) => {
      Object.assign(p.sections[0]!.elements[0]!.enter!, { from: 0.2, to: 1.1 });
      Object.assign(p.sections[0]!.elements[0]!.leave!, { from: 1.5, to: 2.8 });
    });
    const pinned = section();
    const steps = useDocument.getState().past.length;
    switchPin(section().id);
    expect({ ...section(), pinMemory: undefined }).toEqual({ ...loose, pinMemory: undefined });
    switchPin(section().id);
    expect({ ...section(), pinMemory: undefined }).toEqual({ ...pinned, pinMemory: undefined });
    expect(useDocument.getState().past).toHaveLength(steps + 2);
    undo();
    undo();
    expect(section()).toEqual(pinned);
    // Still a valid page, also after saving and loading.
    switchPin(section().id);
    const saved = useDocument.getState().project!;
    expect(migrateProject(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it('a move added while the pin was off fits in with the ones brought back', () => {
    switchPin(section().id);
    setMoving('enter', true);
    useDocument.getState().commit((p) => void (p.sections[0]!.elements[0]!.enter!.to = 2));
    switchPin(section().id);
    setMoving('leave', true);
    switchPin(section().id);
    const { enter, leave } = ball();
    expect(enter!.from).toBe(0);
    expect(leave!.to).toBe(2);
    expect(enter!.to).toBeLessThanOrEqual(leave!.from);
  });

  it('pinning for the first time spreads the moves over the pinned stretch, in one undo step', () => {
    setMoving('enter', true);
    setMoving('leave', true);
    const before = useDocument.getState().project;
    switchPin(section().id);
    expect(useDocument.getState().project!.sections[0]!.pin).toBe(2);
    expect([ball().enter, ball().leave]).toMatchObject([{ from: 0, to: 0.7 }, { from: 1.3, to: 2 }]);
    undo();
    expect(useDocument.getState().project).toEqual(before);
  });

  it('turns Fade out after on and off', () => {
    setFadingOut(true);
    expect(ball().appear.fadeOut).toBe(0.3);
    setFadingOut(false);
    expect(ball().appear.fadeOut).toBeNull();
  });
});
