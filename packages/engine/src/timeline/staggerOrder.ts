import type { Element, Stagger } from '@mg/schema';

type Box = Pick<Element, 'id' | 'x' | 'y' | 'width' | 'height'>;

/** Small seeded PRNG (mulberry32): the same seed gives the same "random" order everywhere. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cx = (b: Box) => b.x + b.width / 2;
const cy = (b: Box) => b.y + b.height / 2;

/**
 * Order targets for a stagger. `items` come in timeline (sequence) order, which is what
 * "selection" keeps. Ties keep that order (Array.sort is stable).
 */
export function staggerOrder<T extends Box>(items: readonly T[], order: Stagger['order'], seed: number): T[] {
  const list = [...items];
  switch (order) {
    case 'selection':
      return list;
    case 'leftToRight':
      return list.sort((a, b) => cx(a) - cx(b));
    case 'rightToLeft':
      return list.sort((a, b) => cx(b) - cx(a));
    case 'topToBottom':
      return list.sort((a, b) => cy(a) - cy(b));
    case 'bottomToTop':
      return list.sort((a, b) => cy(b) - cy(a));
    case 'centerOut':
    case 'edgesIn': {
      const minX = Math.min(...list.map((b) => b.x));
      const minY = Math.min(...list.map((b) => b.y));
      const maxX = Math.max(...list.map((b) => b.x + b.width));
      const maxY = Math.max(...list.map((b) => b.y + b.height));
      const mx = (minX + maxX) / 2;
      const my = (minY + maxY) / 2;
      const dist = (b: Box) => Math.hypot(cx(b) - mx, cy(b) - my);
      const sign = order === 'centerOut' ? 1 : -1;
      return list.sort((a, b) => sign * (dist(a) - dist(b)));
    }
    case 'random': {
      const rand = seededRandom(seed);
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [list[i], list[j]] = [list[j]!, list[i]!];
      }
      return list;
    }
  }
}
