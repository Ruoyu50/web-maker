import { useUi } from '../store/uiStore';

const NOTICE_MS = 8000;
let timer: ReturnType<typeof setTimeout> | undefined;

/** A short message in the top bar that goes away by itself. */
export function notify(notice: string): void {
  useUi.getState().set({ notice });
  clearTimeout(timer);
  timer = setTimeout(() => useUi.getState().set({ notice: null }), NOTICE_MS);
}
