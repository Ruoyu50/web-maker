/** Marker for "the selected elements disagree on this value". */
export const MIXED = Symbol('mixed');
export type Maybe<T> = T | typeof MIXED;

/** The common value across items, or MIXED. */
export function shared<T, V>(items: readonly T[], get: (item: T) => V): Maybe<V> {
  if (items.length === 0) return MIXED;
  const first = get(items[0]!);
  const key = JSON.stringify(first);
  return items.every((i) => JSON.stringify(get(i)) === key) ? first : MIXED;
}
