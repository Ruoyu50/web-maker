import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { resolveColor, type Project } from '@mg/schema';
import type { FadeProperty } from '../motion/motionState';
import { createPlayer } from '../player/player';
import { createStageRenderer, type StageRenderer } from '../render/stageRenderer';
import { injectPageCss, pageTemplate, stageScale, viewportFraction } from './layout';
import { bindTemplate, type SectionRuntime, type TemplateBinding } from './templates';

export interface PageOptions {
  /** Default: the viewer's `prefers-reduced-motion` setting. */
  reducedMotion?: boolean;
  fadeProperty?: FadeProperty;
}

export interface PageSection extends SectionRuntime {
  readonly fit: HTMLElement;
  scale(): number;
  entered(): boolean;
  step(direction: 1 | -1): void;
  stepIndex(): number;
}

export interface Page {
  readonly sections: readonly PageSection[];
  readonly reducedMotion: boolean;
  /** Recompute sizes and scroll positions (call after the host changes size). */
  refresh(): void;
  destroy(): void;
}

/** Where a section starts playing: its top crosses this line (fraction of the viewport). */
const ENTER_LINE = 0.75;

/**
 * Plays a whole project as one scrolling web page: every section stacked in order, each driven
 * by its playback template. Used by the editor's page preview and by the exported file, so the
 * root should be the page body (window scroll).
 */
export function createPage(root: HTMLElement, project: Project, options: PageOptions = {}): Page {
  // Registered here, not on import: the editor imports the engine without ever scrolling a page.
  gsap.registerPlugin(ScrollTrigger);
  const doc = root.ownerDocument;
  const win = doc.defaultView!;
  injectPageCss(doc);
  const reducedMotion = options.reducedMotion ?? win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const pageEl = doc.createElement('div');
  pageEl.className = 'mg-page';
  root.appendChild(pageEl);

  // ---- DOM, renderers and players ----
  const renderers: StageRenderer[] = [];
  const parts = project.sections.map((section) => {
    const template = pageTemplate(section.template);
    const element = doc.createElement('section');
    element.className = 'mg-section';
    element.dataset.sectionId = section.id;
    element.dataset.template = template;
    element.setAttribute('aria-label', section.name);
    const frame = div(doc, 'mg-frame');
    frame.style.background = resolveColor(section.background.color, project.tokens);
    const fit = div(doc, 'mg-fit');
    const scaler = div(doc, 'mg-scale');
    fit.appendChild(scaler);
    frame.appendChild(fit);
    element.appendChild(frame);
    pageEl.appendChild(element);

    const renderer = createStageRenderer(scaler, 'player');
    renderer.update(section, { tokens: project.tokens, assets: project.assets });
    renderers.push(renderer);
    const player = createPlayer(renderer, section, project, {
      viewport: template === 'scrollTrigger' ? 'all' : 'viewport',
      reducedMotion,
      fadeProperty: options.fadeProperty,
    });
    return { section, template, element, frame, fit, scaler, player, scale: 1 };
  });

  const layout = () => {
    const vw = doc.documentElement.clientWidth || win.innerWidth;
    for (const p of parts) {
      p.scale = stageScale(p.section.stage, p.template, vw, win.innerHeight);
      p.fit.style.width = `${p.section.stage.width * p.scale}px`;
      p.fit.style.height = `${p.section.stage.height * p.scale}px`;
      p.scaler.style.transform = `scale(${p.scale})`;
    }
  };
  layout();

  // ---- templates (top to bottom, so pins push later sections down) ----
  const bindings: TemplateBinding[] = parts.map((p) => bindTemplate(p));
  const entered = parts.map(() => false);
  const live = parts.map(() => false);
  let activeClick = -1;

  /** Viewport checks, once per frame while scrolling: start sections and viewport groups. */
  const check = () => {
    const vh = win.innerHeight;
    const atBottom = win.scrollY + vh >= doc.documentElement.scrollHeight - 2;
    const reached = (y: number, line: number) => y <= line * vh || (atBottom && y < vh);
    activeClick = -1;
    parts.forEach((p, i) => {
      const box = p.element.getBoundingClientRect();
      const visible = box.bottom > 0 && box.top < vh;
      if (visible !== live[i]) {
        live[i] = visible;
        p.player.setLive(visible);
      }
      const frameBox = p.frame.getBoundingClientRect();
      if (!entered[i] && reached(frameBox.top, ENTER_LINE)) {
        entered[i] = true;
        bindings[i]!.enter();
      }
      if (p.template === 'click' && frameBox.top <= vh / 2 && frameBox.bottom > vh / 2) activeClick = i;
      const stageTop = p.fit.getBoundingClientRect().top;
      for (const g of p.player.groups) {
        if (!g.played() && reached(stageTop + g.top * p.scale, viewportFraction(g.viewportLine, vh))) g.play();
      }
    });
  };
  let raf = 0;
  const onScroll = () => {
    if (!raf) raf = win.requestAnimationFrame(() => ((raf = 0), check()));
  };
  const onKey = (e: KeyboardEvent) => {
    if (activeClick < 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    bindings[activeClick]!.step(e.key === 'ArrowRight' ? 1 : -1);
  };
  win.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('resize', onScroll);
  win.addEventListener('keydown', onKey);
  ScrollTrigger.addEventListener('refreshInit', layout);
  ScrollTrigger.addEventListener('refresh', check);
  ScrollTrigger.refresh();
  check();

  const sections: PageSection[] = parts.map((p, i) => ({
    section: p.section,
    template: p.template,
    element: p.element,
    frame: p.frame,
    fit: p.fit,
    player: p.player,
    scale: () => p.scale,
    entered: () => entered[i]!,
    step: (d) => bindings[i]!.step(d),
    stepIndex: () => bindings[i]!.stepIndex(),
  }));

  return {
    sections,
    reducedMotion,
    refresh: () => ScrollTrigger.refresh(),
    destroy() {
      win.cancelAnimationFrame(raf);
      win.removeEventListener('scroll', onScroll);
      win.removeEventListener('resize', onScroll);
      win.removeEventListener('keydown', onKey);
      ScrollTrigger.removeEventListener('refreshInit', layout);
      ScrollTrigger.removeEventListener('refresh', check);
      bindings.forEach((b) => b.destroy());
      parts.forEach((p) => p.player.destroy());
      renderers.forEach((r) => r.destroy());
      pageEl.remove();
    },
  };
}

function div(doc: Document, className: string): HTMLDivElement {
  const el = doc.createElement('div');
  el.className = className;
  return el;
}
