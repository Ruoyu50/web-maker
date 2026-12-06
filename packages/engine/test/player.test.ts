import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  FEEL_IDS,
  createProject,
  createRect,
  createText,
  createTrack,
  type Element,
  type Project,
  type Section,
  type Track,
  type TrackKind,
} from '@mg/schema';
import { createPlayer, createStageRenderer, mirrorEase, motionCss, REST, type Player, type StageRenderer } from '../src';

const linear = { kind: 'custom' as const, duration: 1, ease: 'none', extra: {} };

let project: Project;
let section: Section;
let renderer: StageRenderer;
let player: Player | null = null;

beforeEach(() => {
  document.body.innerHTML = '';
  project = createProject();
  section = project.sections[0]!;
  renderer = createStageRenderer(document.body, 'player');
});

afterEach(() => {
  player?.destroy();
  player = null;
});

function add(el: Element, ...tracks: Track[]): Element {
  el.tracks = tracks;
  section.elements.push(el);
  return el;
}

function track(kind: TrackKind, effect: string, params: Track['effect']['params'] = {}, patch: Partial<Track> = {}): Track {
  return { ...createTrack(kind, FEEL_IDS.smooth, effect), feel: linear, effect: { id: effect, params }, ...patch };
}

function play() {
  renderer.update(section, { tokens: project.tokens, assets: project.assets });
  player = createPlayer(renderer, section, project);
  return player;
}

describe('player', () => {
  it('in: starts in the away state, ends at rest; seeking is deterministic', () => {
    const a = add(createRect(), track('in', 'fade'));
    const p = play();
    expect(p.duration).toBe(1);
    expect(p.motionOf(a.id)!.opacity).toBe(0);
    p.seek(0.5);
    expect(p.motionOf(a.id)!.opacity).toBeCloseTo(0.5);
    p.seek(1);
    expect(p.motionOf(a.id)!.opacity).toBe(1);
    p.seek(0);
    expect(p.motionOf(a.id)!.opacity).toBe(0);
  });

  it('writes motion to CSS the renderer never touches (filter, translate)', () => {
    const a = add(createRect(), track('in', 'fade'));
    const p = play();
    p.seek(0.25);
    expect(renderer.getNode(a.id)!.style.filter).toBe('opacity(0.25)');
    p.seek(1);
    expect(renderer.getNode(a.id)!.style.filter).toBe('');
  });

  it('slide: 4 directions scaled by the feel distance, or a custom marker offset', () => {
    const feel = { ...linear, extra: { distance: 2 } };
    const left = add(createRect(), track('in', 'slide', { direction: 'left', distance: 50 }, { feel }));
    const custom = add(createRect(), track('in', 'slide', { direction: 'custom', dx: 30, dy: -40, fade: false }, { timing: { mode: 'exact', offset: 0 } }));
    const p = play();
    expect(p.motionOf(left.id)).toMatchObject({ x: -100, y: 0, opacity: 0 });
    expect(p.motionOf(custom.id)).toMatchObject({ x: 30, y: -40, opacity: 1 });
    p.seek(p.duration);
    expect(p.motionOf(left.id)).toMatchObject({ x: 0, y: 0, opacity: 1 });
  });

  it('out is the reverse of in: rest → away, with a mirrored ease', () => {
    const a = add(createRect(), track('in', 'scale', { from: 0.5 }), track('out', 'scale', { from: 0.5 }, { timing: { mode: 'afterPrevious', offset: 1 } }));
    const p = play();
    p.seek(1.5);
    expect(p.motionOf(a.id)).toMatchObject({ scale: 1, opacity: 1 });
    p.seek(2.5);
    expect(p.motionOf(a.id)!.scale).toBeCloseTo(0.75);
    p.seek(3);
    expect(p.motionOf(a.id)).toMatchObject({ scale: 0.5, opacity: 0 });
    expect(mirrorEase('back.out(1.8)')).toBe('back.in(1.8)');
    expect(mirrorEase('power2.in')).toBe('power2.out');
    expect(mirrorEase('sine.inOut')).toBe('sine.inOut');
  });

  it('blur fade and mask reveal', () => {
    const blur = add(createRect(), track('in', 'blurFade', { blur: 20 }));
    const mask = add(createRect(), track('in', 'maskReveal', { direction: 'top' }, { timing: { mode: 'exact', offset: 0 } }));
    const p = play();
    expect(p.motionOf(blur.id)).toMatchObject({ blur: 20, opacity: 0 });
    expect(p.motionOf(mask.id)).toMatchObject({ clipB: 100 });
    p.seek(0.5);
    expect(motionCss(p.motionOf(mask.id)!).clipPath).toBe('inset(0% 0% 50% 0%)');
  });

  it('emphasis pulse returns to rest; loops repeat without extending the timeline', () => {
    const a = add(createRect(), track('in', 'fade'), track('emphasis', 'pulse', { amount: 0.2 }), track('loop', 'float', { distance: 10, period: 2 }));
    const p = play();
    expect(p.duration).toBe(2);
    p.seek(1.5);
    expect(p.motionOf(a.id)!.emScale).toBeCloseTo(1.2);
    p.seek(2);
    expect(p.motionOf(a.id)!.emScale).toBeCloseTo(1);
    // Loop started at 1 (after the in); at t=2 it's half a cycle in = the top of the float.
    expect(p.motionOf(a.id)!.lpY).toBeCloseTo(-10);
    p.seek(0.5);
    expect(p.motionOf(a.id)!.lpY).toBe(0);
  });

  it('per-word reveal splits the text and staggers the words', () => {
    const t = add(createText({ text: 'one two three' }), track('in', 'wordReveal', { spread: 0.5, rise: 0 }));
    const p = play();
    expect(p.duration).toBe(2);
    const node = renderer.getNode(t.id)!;
    const words = Array.from(node.children) as HTMLElement[];
    expect(words.map((w) => w.textContent)).toEqual(['one', 'two', 'three']);
    p.seek(1);
    const opacity = (i: number) => Number(words[i]!.style.opacity);
    expect(opacity(0)).toBe(1);
    expect(opacity(1)).toBeCloseTo(0.5);
    expect(opacity(2)).toBe(0);
    p.destroy();
    player = null;
    expect(node.textContent).toBe('one two three');
    expect(node.children.length).toBe(0);
  });

  it('click tracks wait for a click', () => {
    const a = add(createRect(), track('in', 'fade', {}, { trigger: { type: 'click', targetId: null } }));
    const p = play();
    expect(p.duration).toBe(0);
    expect(p.motionOf(a.id)!.opacity).toBe(0);
    renderer.getNode(a.id)!.dispatchEvent(new MouseEvent('click'));
    expect(renderer.getNode(a.id)!.style.cursor).toBe('pointer');
  });

  it('destroy puts every node back to rest', () => {
    const a = add(createRect(), track('in', 'slide'));
    const p = play();
    expect(renderer.getNode(a.id)!.style.filter).not.toBe('');
    p.destroy();
    player = null;
    const s = renderer.getNode(a.id)!.style;
    expect([s.filter, s.getPropertyValue('translate'), s.getPropertyValue('clip-path')]).toEqual(['', '', '']);
  });

  it('seek keeps playing mid-playback, but stays paused after the end', () => {
    add(createRect(), track('in', 'fade'));
    const p = play();
    p.play();
    p.seek(0.5);
    expect(p.isPlaying()).toBe(true);
    p.seek(p.duration);
    expect(p.isPlaying()).toBe(false);
    p.seek(0);
    expect(p.isPlaying()).toBe(false);
    p.restart();
    expect(p.isPlaying()).toBe(true);
  });

  it('motionCss is empty at rest', () => {
    expect(motionCss({ ...REST })).toEqual({ translate: '', scale: '', filter: '', clipPath: '' });
  });
});
