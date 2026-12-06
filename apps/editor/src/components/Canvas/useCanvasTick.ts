import { useEffect, useState } from 'react';

const listeners = new Set<() => void>();
let frame = 0;

/** Ask everything positioned over the page to re-measure (scroll, resize, re-render). */
export function notifyCanvasChanged(): void {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    for (const fn of listeners) fn();
  });
}

/** Re-render when the page moves under the overlay. */
export function useCanvasTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return tick;
}
