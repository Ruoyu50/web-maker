import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Section } from '@mg/schema';
import type { Player } from '../player/player';
import type { PageTemplate } from './layout';

/*
 * How each playback template drives a section's player.
 *
 *   auto           plays once when the section scrolls into view (the first one on load)
 *   click          the first step plays on entering; click or → plays the next, ← goes back
 *   scrollPinned   the section pins while scrolling `scrollLength` viewport heights; the scroll
 *                  position is the timeline position, so scrolling up plays it backwards
 *   scrollTrigger  no section timeline: each element plays once as it enters the viewport
 *                  (handled by the player's viewport groups, see page.ts)
 */

export interface SectionRuntime {
  readonly section: Section;
  readonly template: PageTemplate;
  readonly element: HTMLElement;
  readonly frame: HTMLElement;
  readonly player: Player;
}

export interface TemplateBinding {
  /** The section has scrolled into view (called once). */
  enter(): void;
  /** Click-to-advance: next (1) or previous (-1) step. No-op for other templates. */
  step(direction: 1 | -1): void;
  /** Current click-to-advance step: -1 before the first, then 0 … steps.length - 1. */
  stepIndex(): number;
  destroy(): void;
}

const NONE = { step() {}, stepIndex: () => -1 };

export function bindTemplate(rt: SectionRuntime): TemplateBinding {
  switch (rt.template) {
    case 'click':
      return bindClick(rt);
    case 'scrollPinned':
      return bindScrollPinned(rt);
    case 'scrollTrigger':
      return { ...NONE, enter() {}, destroy() {} };
    default:
      return { ...NONE, enter: () => rt.player.play(), destroy() {} };
  }
}

function bindClick(rt: SectionRuntime): TemplateBinding {
  const { player, frame } = rt;
  let index = -1;
  const go = (i: number) => {
    const next = Math.max(-1, Math.min(player.steps.length - 1, i));
    if (next === index) return;
    index = next;
    player.tweenTo(index < 0 ? 0 : player.steps[index]!);
    frame.dataset.moreSteps = String(index < player.steps.length - 1);
  };
  const onClick = () => go(index + 1);
  frame.addEventListener('click', onClick);
  return {
    enter: () => index < 0 && go(0),
    step: (d) => go(index + d),
    stepIndex: () => index,
    destroy: () => frame.removeEventListener('click', onClick),
  };
}

function bindScrollPinned(rt: SectionRuntime): TemplateBinding {
  const { player, frame } = rt;
  const scrub = (self: ScrollTrigger) => player.seek(self.progress * player.duration);
  const trigger = ScrollTrigger.create({
    trigger: frame,
    start: 'top top',
    end: () => `+=${rt.section.templateOptions.scrollLength * window.innerHeight}`,
    pin: true,
    anticipatePin: 1,
    onUpdate: scrub,
    onRefresh: scrub,
  });
  return { ...NONE, enter() {}, destroy: () => trigger.kill() };
}
