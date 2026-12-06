import { distanceScale, mirrorEase, num } from './params';
import type { BuildContext, DurationContext, EffectDef } from './types';

/*
 * Per-character / per-word reveals (SplitText). Each unit fades and rises into place, one after
 * another. The schedule counts units from the text so it can size the track without a DOM.
 */

type Unit = 'chars' | 'words';

/** How many units SplitText will produce (whitespace is not a unit). */
export function countTextUnits(text: string, unit: Unit): number {
  if (unit === 'words') return text.split(/\s+/).filter(Boolean).length;
  return Array.from(text).filter((c) => !/\s/.test(c)).length;
}

function unitsOf(ctx: DurationContext, unit: Unit): number {
  return ctx.element.type === 'text' ? countTextUnits(ctx.element.style.text, unit) : 1;
}

function textReveal(unit: Unit, label: string, spread: number): EffectDef {
  const duration = (ctx: DurationContext) =>
    ctx.feel.duration + num(ctx.params, 'spread', spread) * Math.max(0, unitsOf(ctx, unit) - 1);

  return {
    id: unit === 'chars' ? 'charReveal' : 'wordReveal',
    label,
    kinds: ['in', 'out'],
    textOnly: true,
    params: [
      { key: 'spread', label: 'Unit delay', type: 'number', default: spread, min: 0, max: 1, step: 0.01, unit: 's' },
      { key: 'rise', label: 'Rise', type: 'number', default: 0.5, min: 0, max: 4, step: 0.05, unit: 'em' },
    ],
    duration,
    build(ctx: BuildContext) {
      const els = ctx.element.type === 'text' ? ctx.split(unit) : [];
      const fontSize = ctx.element.type === 'text' ? ctx.element.style.fontSize : 0;
      const rise = num(ctx.params, 'rise', 0.5) * fontSize * distanceScale(ctx.feel.extra);
      const off = { opacity: 0, y: rise };
      const rest = { opacity: 1, y: 0 };
      if (els.length === 0) return;
      // `amount` spreads the starts over the scheduled span, whatever the actual unit count.
      const amount = Math.max(0, ctx.duration - ctx.feel.duration);
      const common = { duration: ctx.feel.duration, stagger: { amount } };
      if (ctx.mode === 'out') {
        ctx.tl.fromTo(els, rest, { ...off, ...common, ease: mirrorEase(ctx.feel.ease), immediateRender: false }, ctx.at);
      } else {
        ctx.tl.fromTo(els, off, { ...rest, ...common, ease: ctx.feel.ease, immediateRender: true }, ctx.at);
      }
    },
  };
}

export const charReveal = textReveal('chars', 'Per character', 0.03);
export const wordReveal = textReveal('words', 'Per word', 0.08);
