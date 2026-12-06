import { afterEach, describe, expect, it } from 'vitest';
import { FEEL_IDS, createProject, createRect, createSection, createTrack, type PlaybackTemplate, type Project } from '@mg/schema';
import { createPage, pageTemplate, stageScale, viewportFraction, type Page } from '../src';

/*
 * Structure and wiring of the page runtime. jsdom has no layout or real scrolling, so scroll
 * behaviour itself is covered by the Playwright tests in e2e/page (Chromium + WebKit).
 */

let page: Page | null = null;
afterEach(() => {
  page?.destroy();
  page = null;
  document.body.innerHTML = '';
});

function project(...templates: PlaybackTemplate[]): Project {
  const p = createProject();
  p.sections = templates.map((t, i) => {
    const s = createSection(`S${i}`);
    s.template = t;
    const r = createRect({ x: 100, y: 100 });
    r.tracks = [{ ...createTrack('in', FEEL_IDS.smooth, 'fade'), feel: { kind: 'custom', duration: 1, ease: 'none', extra: {} } }];
    s.elements = [r];
    return s;
  });
  return p;
}

describe('createPage', () => {
  it('stacks every section with its template, each with its own player', () => {
    page = createPage(document.body, project('auto', 'click', 'scrollPinned', 'scrollTrigger'), { reducedMotion: false });
    const sections = [...document.querySelectorAll<HTMLElement>('.mg-section')];
    expect(sections.map((s) => s.dataset.template)).toEqual(['auto', 'click', 'scrollPinned', 'scrollTrigger']);
    expect(sections.every((s) => s.querySelector('.mg-stage .mg-el'))).toBe(true);
    expect(page.sections.map((s) => s.player.duration)).toEqual([1, 1, 1, 0]);
    // scrollTrigger: no section timeline, each element is a viewport group.
    expect(page.sections[3]!.player.groups).toHaveLength(1);
  });

  it('click sections step forwards and back within their steps', () => {
    page = createPage(document.body, project('click'), { reducedMotion: false });
    const s = page.sections[0]!;
    // jsdom puts everything at y = 0, so the section has "entered" and played its first step.
    expect(s.entered()).toBe(true);
    expect(s.stepIndex()).toBe(0);
    s.step(1);
    expect(s.stepIndex()).toBe(0); // only one step
    s.step(-1);
    expect(s.stepIndex()).toBe(-1);
  });

  it('destroy removes the page and its styles stay for the next one', () => {
    page = createPage(document.body, project('auto'));
    page.destroy();
    page = null;
    expect(document.querySelector('.mg-page')).toBeNull();
    expect(document.getElementById('mg-page-css')).not.toBeNull();
  });

  it('later templates map to their closest neighbour', () => {
    expect(pageTemplate('horizontal')).toBe('scrollPinned');
    expect(pageTemplate('stepper')).toBe('click');
  });
});

describe('layout', () => {
  it('screen templates fit the stage in the viewport; scrollTrigger fits the width without upscaling', () => {
    const stage = { width: 1920, height: 1080 };
    expect(stageScale(stage, 'auto', 1440, 900)).toBeCloseTo(0.75);
    expect(stageScale(stage, 'auto', 1440, 600)).toBeCloseTo(600 / 1080);
    expect(stageScale(stage, 'scrollTrigger', 1440, 600)).toBeCloseTo(0.75);
    expect(stageScale(stage, 'scrollTrigger', 2560, 1440)).toBe(1);
  });

  it('reads viewport lines', () => {
    expect(viewportFraction('80%', 1000)).toBe(0.8);
    expect(viewportFraction('center', 1000)).toBe(0.5);
    expect(viewportFraction('200px', 1000)).toBe(0.2);
    expect(viewportFraction('nonsense', 1000)).toBe(0.8);
  });
});
