export interface DragHandlers {
  move(ev: PointerEvent): void;
  up(ev: PointerEvent): void;
}

/** Follow the pointer until it is released, outside React's event system. */
export function trackPointer(handlers: DragHandlers): void {
  const move = (ev: PointerEvent) => handlers.move(ev);
  const up = (ev: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    handlers.up(ev);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}
