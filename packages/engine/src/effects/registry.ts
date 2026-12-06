import type { Element, Track, TrackKind } from '@mg/schema';
import { breathe, float, pulse } from './ambient';
import { blurFade, fade, maskReveal, scale, slide } from './inOut';
import { resolveParams } from './params';
import { charReveal, wordReveal } from './text';
import type { EffectDef, Params } from './types';

/** Every effect the engine can play, in picker order. */
export const EFFECTS: readonly EffectDef[] = [
  fade,
  slide,
  scale,
  blurFade,
  maskReveal,
  charReveal,
  wordReveal,
  pulse,
  breathe,
  float,
];

const byId = new Map(EFFECTS.map((e) => [e.id, e]));

export function getEffect(id: string): EffectDef | undefined {
  return byId.get(id);
}

/** Effects offered for a track kind on these elements (text-only effects need all-text). */
export function effectsFor(kind: TrackKind, elements: readonly Pick<Element, 'type'>[]): EffectDef[] {
  const allText = elements.length > 0 && elements.every((e) => e.type === 'text');
  return EFFECTS.filter((e) => e.kinds.includes(kind) && (!e.textOnly || allText));
}

/**
 * The effect a track actually plays, with its params resolved. Unknown effects, or text effects
 * on non-text elements, fall back to the kind's basic effect so a project never fails to play.
 */
export function effectOf(track: Pick<Track, 'kind' | 'effect'>, element: Pick<Element, 'type'>): { def: EffectDef; params: Params } {
  let def = getEffect(track.effect.id);
  if (!def || !def.kinds.includes(track.kind) || (def.textOnly && element.type !== 'text')) {
    def = FALLBACK[track.kind];
  }
  return { def, params: resolveParams(def, def.id === track.effect.id ? track.effect.params : {}) };
}

const FALLBACK: Record<TrackKind, EffectDef> = {
  in: fade,
  out: fade,
  emphasis: pulse,
  loop: breathe,
  scroll: fade,
  interaction: pulse,
};
