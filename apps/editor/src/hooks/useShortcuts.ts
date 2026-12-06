import { useEffect } from 'react';
import * as act from '../store/actions';
import { useUi, type Tool } from '../store/uiStore';
import { currentSection } from '../store/selectors';
import { useDocument } from '../store/documentStore';
import { importImageFiles } from '../lib/images';
import { openImagePicker } from '../lib/imagePicker';
import { zoomBy, zoomTo, zoomToFit } from '../components/Canvas/viewport';

const TOOL_KEYS: Record<string, Tool> = { v: 'move', r: 'rect', o: 'ellipse', t: 'text', h: 'hand' };

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Run a command and report the key as handled. */
const run = (fn: () => unknown) => {
  fn();
  return true;
};

const section = () => currentSection(useDocument.getState().project, useUi.getState().sectionId);

/**
 * Figma-like shortcuts. Uses `code` for brackets/letters with modifiers so they work
 * on any keyboard layout and with Option held on macOS.
 */
function handleKey(e: KeyboardEvent): boolean {
  const mod = e.metaKey || e.ctrlKey;
  const key = e.key.toLowerCase();
  const code = e.code;
  const ui = useUi.getState();

  if (mod) {
    if (code === 'KeyZ') return run(() => e.shiftKey ? act.redo() : act.undo());
    if (code === 'KeyY') return run(() => act.redo());
    if (code === 'KeyA') return run(() => act.selectAll());
    if (code === 'KeyD') return run(() => act.duplicateSelection());
    if (code === 'KeyC') return run(() => act.copySelection());
    if (code === 'KeyX') return run(() => act.cutSelection());
    if (code === 'KeyV') {
      schedulePaste();
      return false; // don't preventDefault: the native paste event may carry OS images
    }
    if (code === 'KeyG') return run(() => e.shiftKey ? act.ungroupSelection() : act.groupSelection());
    if (code === 'KeyL' && e.shiftKey) return run(() => act.toggleFlag('locked'));
    if (code === 'KeyH' && e.shiftKey) return run(() => act.toggleFlag('hidden'));
    if (code === 'KeyK' && e.shiftKey) return run(() => openImagePicker());
    if (code === 'BracketRight') return run(() => act.zOrder(e.shiftKey ? 'front' : 'forward'));
    if (code === 'BracketLeft') return run(() => act.zOrder(e.shiftKey ? 'back' : 'backward'));
    if (code === 'Equal') return run(() => zoomBy(1.25));
    if (code === 'Minus') return run(() => zoomBy(1 / 1.25));
    if (code === 'Digit0') return run(() => zoomTo(1));
    return false;
  }

  if (e.altKey) {
    if (e.shiftKey && code === 'KeyH') return run(() => act.distribute('horizontal'));
    if (e.shiftKey && code === 'KeyV') return run(() => act.distribute('vertical'));
    const aligns = { KeyA: 'left', KeyD: 'right', KeyH: 'hcenter', KeyW: 'top', KeyS: 'bottom', KeyV: 'vcenter' } as const;
    const op = aligns[code as keyof typeof aligns];
    if (op) return run(() => act.align(op));
    return false;
  }

  if (e.shiftKey && code === 'Digit0') return run(() => zoomTo(1));
  if (e.shiftKey && code === 'Digit1') return run(() => zoomToFit(section()));

  const step = e.shiftKey ? 10 : 1;
  switch (e.key) {
    case 'ArrowLeft': return run(() => act.nudge(-step, 0));
    case 'ArrowRight': return run(() => act.nudge(step, 0));
    case 'ArrowUp': return run(() => act.nudge(0, -step));
    case 'ArrowDown': return run(() => act.nudge(0, step));
    case 'Delete':
    case 'Backspace': return run(() => act.deleteSelection());
    case 'Escape':
      if (ui.tool !== 'move') return run(() => ui.set({ tool: 'move' }));
      if (ui.selectedIds.length) return run(() => act.selectParent());
      return false;
    case 'Enter': return run(() => act.selectChildren());
  }

  const tool = TOOL_KEYS[key];
  if (tool && !e.shiftKey) return run(() => ui.set({ tool }));
  return false;
}

// Cmd+V: paste our clipboard unless the native paste event brings image files first.
let pendingPaste: ReturnType<typeof setTimeout> | undefined;
function schedulePaste() {
  clearTimeout(pendingPaste);
  pendingPaste = setTimeout(() => act.paste(), 0);
}

async function onPasteEvent(e: ClipboardEvent) {
  if (isTyping(e.target)) return;
  const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
  if (files.length === 0) return;
  clearTimeout(pendingPaste);
  e.preventDefault();
  act.addImages(await importImageFiles(files));
}

export function useShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target) || useUi.getState().previewOpen) return;
      if (e.key === ' ' && !e.repeat) {
        useUi.getState().set({ spaceHeld: true });
        e.preventDefault();
        return;
      }
      if (handleKey(e)) e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') useUi.getState().set({ spaceHeld: false });
    };
    const onBlur = () => useUi.getState().set({ spaceHeld: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('paste', onPasteEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('paste', onPasteEvent);
    };
  }, []);
}
