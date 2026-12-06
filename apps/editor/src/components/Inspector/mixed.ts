import type { Draft } from 'immer';
import type { Element, Section } from '@mg/schema';
import { editSection, editSectionGesture } from '../../store/actions';

/** Marker for "the selected elements disagree on this value". */
export const MIXED = Symbol('mixed');
export type Maybe<T> = T | typeof MIXED;

/** The common value across items, or MIXED. Objects compare by JSON (token refs). */
export function shared<T, V>(items: readonly T[], get: (item: T) => V): Maybe<V> {
  if (items.length === 0) return MIXED;
  const first = get(items[0]!);
  const key = JSON.stringify(first);
  return items.every((i) => JSON.stringify(get(i)) === key) ? first : MIXED;
}

/**
 * Apply a change to each selected element. `live` joins the current gesture (scrubbing,
 * color dragging) instead of creating its own undo step.
 */
export function applyToSelection(
  ids: readonly string[],
  apply: (el: Draft<Element>, section: Draft<Section>) => void,
  live = false,
): void {
  const fn = (s: Draft<Section>) => {
    for (const id of ids) {
      const el = s.elements.find((e) => e.id === id);
      if (el) apply(el, s);
    }
  };
  if (live) editSectionGesture(fn);
  else editSection(fn);
}
