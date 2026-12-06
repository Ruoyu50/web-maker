import type { EffectParamValue } from '@mg/schema';
import type { EffectDef, Params } from './types';

/** The effect's defaults overlaid with the track's stored params. */
export function resolveParams(def: EffectDef, stored: Record<string, EffectParamValue>): Params {
  const out: Params = {};
  for (const p of def.params) out[p.key] = stored[p.key] ?? p.default;
  return out;
}

export const num = (params: Params, key: string, fallback = 0): number => {
  const v = params[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
};

export const str = (params: Params, key: string, fallback = ''): string => {
  const v = params[key];
  return typeof v === 'string' ? v : fallback;
};

export const bool = (params: Params, key: string, fallback = false): boolean => {
  const v = params[key];
  return typeof v === 'boolean' ? v : fallback;
};

/**
 * An out-track plays its in-motion backwards, so its ease is mirrored:
 * "power2.out" → "power2.in", "back.out(1.8)" → "back.in(1.8)"; inOut and none stay.
 */
export function mirrorEase(ease: string): string {
  if (/\.inOut\b/.test(ease)) return ease;
  if (/\.out\b/.test(ease)) return ease.replace(/\.out\b/, '.in');
  if (/\.in\b/.test(ease)) return ease.replace(/\.in\b/, '.out');
  return ease;
}

/** Feel "distance" multiplier (Light moves less, Heavy more). */
export const distanceScale = (extra: Record<string, number>) => extra.distance ?? 1;

export const SIDE_OPTIONS = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
] as const;
