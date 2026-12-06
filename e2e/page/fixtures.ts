import { expect, type Page } from '@playwright/test';
import {
  FEEL_IDS,
  createProject,
  createRect,
  createSection,
  createStagger,
  createTrack,
  type Element,
  type PlaybackTemplate,
  type Project,
  type Section,
  type Track,
  type TrackKind,
} from '../../packages/schema/src';

/** Linear 1 s by default, so times and values are easy to predict. */
export function track(kind: TrackKind, effect: string, patch: Partial<Track> = {}, duration = 1): Track {
  return {
    ...createTrack(kind, FEEL_IDS.smooth, effect),
    feel: { kind: 'custom', duration, ease: 'none', extra: {} },
    ...patch,
  };
}

export function rect(name: string, x: number, y: number, ...tracks: Track[]): Element {
  const el = createRect({ name, x, y, width: 300, height: 200 });
  el.tracks = tracks;
  return el;
}

export function section(name: string, template: PlaybackTemplate, elements: Element[], stage = { width: 1920, height: 1080 }): Section {
  const s = createSection(name);
  s.template = template;
  s.stage = stage;
  s.elements = elements;
  s.sequence = elements.map((e) => e.id);
  return s;
}

/**
 * One page that mixes all four templates, top to bottom:
 *   Intro (auto) · Steps (click) · Story (scrollPinned, 2 screens) · Gallery (scrollTrigger, tall)
 */
export function mixedProject(): Project {
  const p = createProject('Mixed templates');
  const intro = section('Intro', 'auto', [rect('Hello', 200, 200, track('in', 'fade'))]);
  const steps = section('Steps', 'click', [
    rect('One', 100, 400, track('in', 'slide')),
    rect('Two', 600, 400, track('in', 'slide')),
    rect('Three', 1100, 400, track('in', 'slide'), track('out', 'fade')),
  ]);
  const story = section('Story', 'scrollPinned', [
    rect('Mover', 100, 400, track('in', 'slide', { effect: { id: 'slide', params: { direction: 'left', distance: 400, fade: false } } }, 2)),
    rect('Fader', 1000, 400, track('in', 'fade', { timing: { mode: 'withPrevious', offset: 0 } }, 2)),
  ]);
  story.templateOptions.scrollLength = 2;
  const gallery = section(
    'Gallery',
    'scrollTrigger',
    [
      rect('Top', 200, 100, track('in', 'fade', {}, 0.5)),
      rect('Middle', 200, 1600, track('in', 'fade', {}, 0.5)),
      rect('Bottom', 200, 3000, track('in', 'fade', {}, 0.5)),
    ],
    { width: 1920, height: 3300 },
  );
  p.sections = [intro, steps, story, gallery];
  return p;
}

/** `count` rects that all fade in together (a batch with no stagger), for the performance check. */
export function manyFades(template: PlaybackTemplate, count: number): Project {
  const p = createProject('Many fades');
  const stagger = { ...createStagger('batch'), interval: 0 };
  const els = Array.from({ length: count }, (_, i) =>
    rect(`R${i}`, 40 + (i % 10) * 185, 60 + Math.floor(i / 10) * 240, track('in', 'fade', { stagger }, 2)),
  );
  els.forEach((e) => (e.width = 160));
  p.sections = [section('Fades', template, els)];
  if (template === 'scrollPinned') p.sections[0]!.templateOptions.scrollLength = 3;
  return p;
}

export async function openPage(page: Page, project: Project, options: Record<string, unknown> = {}) {
  await page.goto('/play.html');
  await page.waitForFunction(() => '__mgLoad' in window);
  await page.evaluate(([p, o]) => void (window as any).__mgLoad(p, o), [project, options] as const);
  await expect(page.locator('.mg-section')).toHaveCount(project.sections.length);
}

/** Motion values of an element in section `i` (reads the engine's state). */
export function motion(page: Page, i: number, id: string) {
  return page.evaluate(([i, id]) => (window as any).__mgPage.sections[i].player.motionOf(id), [i, id] as const);
}

export function sectionState(page: Page, i: number) {
  return page.evaluate((i) => {
    const s = (window as any).__mgPage.sections[i];
    return { time: s.player.time() as number, duration: s.player.duration as number, step: s.stepIndex() as number, entered: s.entered() as boolean };
  }, i);
}

/** Page y where section `i` starts (its pin spacer included). */
export function sectionTop(page: Page, i: number) {
  return page.evaluate((i) => {
    const el = (window as any).__mgPage.sections[i].element as HTMLElement;
    return el.getBoundingClientRect().top + window.scrollY;
  }, i);
}

export async function scrollTo(page: Page, y: number) {
  await page.evaluate((y) => window.scrollTo(0, y), y);
}
