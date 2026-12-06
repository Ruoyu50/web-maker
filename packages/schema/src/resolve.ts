import type { ColorValue, FontValue } from './common';
import type { FeelParams, FeelRef } from './feel';
import type { Project, Tokens } from './project';

/** CSS color for a literal or token reference. Unknown tokens fall back to transparent. */
export function resolveColor(value: ColorValue, tokens: Tokens): string {
  if (typeof value === 'string') return value;
  return tokens.colors.find((t) => t.id === value.token)?.value ?? 'transparent';
}

/** CSS font-family stack for a literal or token reference. */
export function resolveFont(value: FontValue, tokens: Tokens): string {
  if (typeof value === 'string') return value;
  const token = tokens.fonts.find((t) => t.id === value.token);
  if (!token) return 'system-ui, sans-serif';
  const family = /[\s,]/.test(token.family) ? `"${token.family}"` : token.family;
  return token.fallback ? `${family}, ${token.fallback}` : family;
}

/** Concrete feel numbers for a preset or custom reference. */
export function resolveFeel(ref: FeelRef, project: Pick<Project, 'feels' | 'defaultFeelId'>): FeelParams {
  if (ref.kind === 'custom') return { duration: ref.duration, ease: ref.ease, extra: ref.extra };
  const preset =
    project.feels.find((f) => f.id === ref.presetId) ??
    project.feels.find((f) => f.id === project.defaultFeelId) ??
    project.feels[0];
  if (!preset) return { duration: 0.6, ease: 'power2.out', extra: {} };
  return { duration: preset.duration, ease: preset.ease, extra: preset.extra };
}
