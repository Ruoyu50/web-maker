import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { leaveEase, pageMap, PHASES, scrubEase, type Element, type Project, type Section } from '@mg/schema';
import { applyMotion, composeVisual, type MotionState, type PoseShifts } from '../motion/compose';
import type { PageView } from '../render/pageView';
import { applyBox, applyVisual, type StyleContext } from '../render/styles';
import { APPEAR_LINE, elementInFrame, windowShift } from './positions';

gsap.registerPlugin(ScrollTrigger);

export interface ScrollPlayerOptions {
  /** The scrolling element; omit for the window (the exported page). */
  scroller?: HTMLElement;
  /** prefers-reduced-motion: appears become fades, nothing moves. */
  reducedMotion?: boolean;
}

export interface ScrollPlayer {
  /** Re-measure after the viewport changed size. */
  refresh(): void;
  /** Stop everything and put every element back in its normal pose. */
  destroy(): void;
}

/** Seconds between staggered appears. */
export const STAGGER = 0.12;
/** A scrubbed move trails the scroll by this fraction of its feel's duration. */
const SCRUB_LAG = 0.5;

interface Item {
  el: Element;
  section: Section;
  sectionIndex: number;
  node: HTMLElement;
  state: MotionState;
  shifts: PoseShifts;
  render(): void;
}

/**
 * Plays a project's scroll behaviors on a rendered page (the editor's Preview and the exported
 * page run this same code). Pinning is plain CSS (sticky, see pageView); ScrollTrigger drives
 * the scroll-linked moves (scrub), parallax and appear-on-enter.
 *
 * Every position is computed from the page map (section starts in screens × viewport height),
 * not measured, so sticky frames and transforms never confuse the trigger positions.
 */
export function createScrollPlayer(view: PageView, project: Project, options: ScrollPlayerOptions = {}): ScrollPlayer {
  const reduced = !!options.reducedMotion;
  const scroller = options.scroller;
  const map = pageMap(project.sections);
  const vh = () => view.layout.screen;
  const scale = () => view.layout.scale;
  const scrollTop = () => (scroller ? scroller.scrollTop : window.scrollY);
  const sectionTop = (i: number) => map.starts[i]! * vh();
  /** Never "past the end": appear and fade-out triggers stay active down to the bottom. */
  const pageEnd = () => ScrollTrigger.maxScroll(scroller ?? window) + 1;

  /** Top of an element (normal pose) inside its section's frame, CSS px. */
  const topInFrame = (item: Item, at: 'top' | 'center') => elementInFrame(item.section, item.el, view.layout, at);

  const items: Item[] = [];
  project.sections.forEach((section, sectionIndex) => {
    for (const el of section.elements) {
      const hasAppear = el.appear.type !== 'none';
      const hasParallax = el.speed !== 1 && !reduced;
      if (!hasAppear && !el.enter && !el.leave && !hasParallax && el.appear.fadeOut === null) continue;
      const node = view.elementNode(el.id);
      if (!node) continue;
      const state: MotionState = { enter: el.enter ? 0 : 1, leave: 0, appear: hasAppear ? 0 : 1, parallax: 0, out: 0 };
      const item: Item = {
        el,
        section,
        sectionIndex,
        node,
        state,
        shifts: {},
        render: () => applyMotion(node, el, composeVisual(el, state, reduced, item.shifts)),
      };
      items.push(item);
    }
  });

  /** Poses outside the page stay outside the window: depends on the window's shape. */
  const measureShifts = () => {
    const width = scroller ? scroller.clientWidth : document.documentElement.clientWidth;
    for (const item of items) {
      for (const phase of PHASES) {
        const move = item.el[phase];
        if (move) item.shifts[phase] = windowShift(item.section, item.el, move, view.layout, width);
      }
    }
  };
  measureShifts();

  const triggers: ScrollTrigger[] = [];
  const tweens: gsap.core.Animation[] = [];
  const scrollerVars = scroller ? { scroller } : {};

  for (const item of items) {
    item.render();
    const { el } = item;

    // Enter and Leave: a 0 → 1 tween each, whose progress follows the scroll position.
    // (Overshooting eases would leave it past its end pose, so they are swapped out.)
    for (const phase of PHASES) {
      const move = el[phase];
      if (!move) continue;
      const proxy = { t: 0 };
      const tween = gsap.to(proxy, {
        t: 1,
        ease: reduced ? 'none' : phase === 'enter' ? scrubEase(el.feel.ease) : leaveEase(el.feel.ease),
        onUpdate: () => {
          item.state[phase] = proxy.t;
          item.render();
        },
        scrollTrigger: {
          ...scrollerVars,
          start: () => sectionTop(item.sectionIndex) + move.from * vh(),
          end: () => sectionTop(item.sectionIndex) + move.to * vh(),
          scrub: reduced ? true : Math.max(0.05, el.feel.duration * SCRUB_LAG),
          invalidateOnRefresh: true,
        },
      });
      tweens.push(tween);
      if (tween.scrollTrigger) triggers.push(tween.scrollTrigger);
    }

    // Parallax: offset by (speed − 1) × the element's distance from the middle of the window.
    if (el.speed !== 1 && !reduced) {
      const update = () => {
        const top = sectionTop(item.sectionIndex);
        const stuck = Math.min(Math.max(scrollTop() - top, 0), item.section.pin * vh());
        const y = top - scrollTop() + stuck + topInFrame(item, 'center');
        item.state.parallax = ((el.speed - 1) * (y - vh() / 2)) / scale();
        item.render();
      };
      triggers.push(
        ScrollTrigger.create({
          ...scrollerVars,
          start: () => sectionTop(item.sectionIndex) - vh(),
          end: () => sectionTop(item.sectionIndex) + (map.total - map.starts[item.sectionIndex]!) * vh(),
          onUpdate: update,
          onRefresh: update,
        }),
      );
      update();
    }
  }

  // Appear on enter. Staggered elements of one section that enter together play in turn.
  const appearing = items.filter((i) => i.el.appear.type !== 'none');
  const appearStart = (item: Item) => sectionTop(item.sectionIndex) + topInFrame(item, 'top') - APPEAR_LINE * vh();
  const running = new Map<Item, gsap.core.Tween>();

  const play = (item: Item, delay: number) => {
    running.get(item)?.kill();
    const proxy = { t: item.state.appear };
    const tween = gsap.to(proxy, {
      t: 1,
      delay,
      duration: item.el.feel.duration,
      ease: reduced ? 'power1.out' : item.el.feel.ease,
      onUpdate: () => {
        item.state.appear = proxy.t;
        item.render();
      },
    });
    running.set(item, tween);
  };
  const reset = (item: Item) => {
    running.get(item)?.kill();
    running.delete(item);
    item.state.appear = 0;
    item.render();
  };

  const byNode = new Map(appearing.map((i) => [i.node, i]));
  const solo = appearing.filter((i) => !i.el.appear.stagger);
  for (const item of solo) {
    triggers.push(
      ScrollTrigger.create({
        ...scrollerVars,
        start: () => appearStart(item),
        end: pageEnd,
        onEnter: () => play(item, 0),
        onLeaveBack: () => reset(item),
      }),
    );
  }
  project.sections.forEach((_, sectionIndex) => {
    const group = appearing.filter((i) => i.el.appear.stagger && i.sectionIndex === sectionIndex);
    if (group.length === 0) return;
    const enter = (nodes: globalThis.Element[]) => {
      const batch = nodes.map((n) => byNode.get(n as HTMLElement)).filter((i): i is Item => !!i);
      // Top to bottom, then left to right.
      batch.sort((a, b) => a.el.y - b.el.y || a.el.x - b.el.x);
      batch.forEach((item, k) => play(item, k * STAGGER));
    };
    const created = ScrollTrigger.batch(
      group.map((i) => i.node),
      {
        ...scrollerVars,
        interval: 0.1,
        start: (self: ScrollTrigger) => appearStart(byNode.get(self.trigger as HTMLElement)!),
        end: pageEnd,
        onEnter: enter,
        onLeaveBack: (nodes) => nodes.forEach((n) => {
          const item = byNode.get(n as HTMLElement);
          if (item) reset(item);
        }),
      } as ScrollTrigger.BatchVars,
    );
    triggers.push(...created);
  });

  // Fade out after a scroll position; fade back in above it. Time-based, like Appear.
  const fading = items.filter((i) => i.el.appear.fadeOut !== null);
  const fadeStart = (item: Item) => sectionTop(item.sectionIndex) + item.el.appear.fadeOut! * vh();
  const outTweens = new Map<Item, gsap.core.Tween>();
  const fadeTo = (item: Item, target: 0 | 1) => {
    outTweens.get(item)?.kill();
    const proxy = { t: item.state.out };
    outTweens.set(
      item,
      gsap.to(proxy, {
        t: target,
        duration: item.el.feel.duration,
        ease: reduced ? 'power1.out' : item.el.feel.ease,
        onUpdate: () => {
          item.state.out = proxy.t;
          item.render();
        },
      }),
    );
  };
  for (const item of fading) {
    triggers.push(
      ScrollTrigger.create({
        ...scrollerVars,
        start: () => fadeStart(item),
        end: pageEnd,
        onEnter: () => fadeTo(item, 1),
        onLeaveBack: () => fadeTo(item, 0),
      }),
    );
  }

  ScrollTrigger.refresh();
  // Show the scrubbed moves at the current scroll position right away (no catch-up on entry).
  for (const t of tweens) {
    const st = t.scrollTrigger;
    if (st) t.progress(st.progress);
  }
  // Likewise, whatever already faded out above the current position is simply gone.
  for (const item of fading) {
    if (scrollTop() < fadeStart(item)) continue;
    outTweens.get(item)?.kill();
    item.state.out = 1;
    item.render();
  }

  const ctx: StyleContext = { type: project.type, assets: project.assets };
  return {
    refresh() {
      measureShifts();
      for (const item of items) item.render();
      ScrollTrigger.refresh();
    },
    destroy() {
      for (const t of triggers) t.kill();
      for (const t of tweens) t.kill();
      for (const t of running.values()) t.kill();
      for (const t of outTweens.values()) t.kill();
      for (const item of items) {
        applyBox(item.node, item.el);
        applyVisual(item.node, item.el, ctx);
      }
    },
  };
}

/** Whether the visitor asked for less motion. */
export function prefersReducedMotion(win: Window = window): boolean {
  return !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
