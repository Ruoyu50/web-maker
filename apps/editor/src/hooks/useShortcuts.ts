import { useEffect } from 'react';
import * as act from '../store/actions';
import { useUi, type Tool } from '../store/uiStore';
import { addImageFiles } from '../lib/addImageFiles';
import { openImagePicker } from '../lib/imagePicker';
import { setMode, toggleMode, visibleCenter } from '../components/Canvas/canvasGeom';

const TOOL_KEYS: Record<string, Tool> = { v: 'move', r: 'rect', o: 'ellipse', t: 'text' };

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Run a command and report the key as handled. */
const run = (fn: () => unknown) => {
  fn();
  return true;
};

/** Edit-mode shortcuts. Uses `code` for letters with modifiers so they work on any layout. */
function handleEditKey(e: KeyboardEvent): boolean {
  const mod = e.metaKey || e.ctrlKey;
  const code = e.code;
  const ui = useUi.getState();

  if (mod) {
    if (code === 'KeyZ') return run(() => (e.shiftKey ? act.redo() : act.undo()));
    if (code === 'KeyY') return run(() => act.redo());
    if (code === 'KeyA') return run(() => act.selectAll());
    if (code === 'KeyD') return run(() => act.duplicateSelection());
    if (code === 'KeyC') return run(() => act.copySelection());
    if (code === 'KeyX') return run(() => act.cutSelection());
    if (code === 'KeyV') {
      schedulePaste();
      return false; // don't preventDefault: the native paste event may carry OS images
    }
    if (code === 'KeyK' && e.shiftKey) return run(() => openImagePicker());
    if (code === 'BracketRight') return run(() => act.zOrder(e.shiftKey ? 'front' : 'forward'));
    if (code === 'BracketLeft') return run(() => act.zOrder(e.shiftKey ? 'back' : 'backward'));
    return false;
  }

  const step = e.shiftKey ? 10 : 1;
  switch (e.key) {
    case 'ArrowLeft': return ui.selectedIds.length > 0 && run(() => act.nudge(-step, 0));
    case 'ArrowRight': return ui.selectedIds.length > 0 && run(() => act.nudge(step, 0));
    case 'ArrowUp': return ui.selectedIds.length > 0 && run(() => act.nudge(0, -step));
    case 'ArrowDown': return ui.selectedIds.length > 0 && run(() => act.nudge(0, step));
    case 'Delete':
    case 'Backspace': return run(() => act.deleteSelection());
    case 'Escape':
      if (ui.pagesOpen) return run(() => ui.set({ pagesOpen: false }));
      if (ui.tool !== 'move') return run(() => ui.set({ tool: 'move' }));
      if (ui.pagePanelOpen) return run(() => ui.set({ pagePanelOpen: false }));
      if (ui.poseEdit) return run(() => ui.set({ poseEdit: false }));
      return run(() => act.clearSelection());
  }

  const tool = TOOL_KEYS[e.key.toLowerCase()];
  if (tool && !e.shiftKey && !e.altKey) return run(() => ui.set({ tool }));
  return false;
}

// Cmd+V: paste our clipboard unless the native paste event brings image files first.
let pendingPaste: ReturnType<typeof setTimeout> | undefined;
function schedulePaste() {
  clearTimeout(pendingPaste);
  pendingPaste = setTimeout(() => act.paste(), 0);
}

async function onPasteEvent(e: ClipboardEvent) {
  if (isTyping(e.target) || useUi.getState().mode !== 'edit') return;
  const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
  if (files.length === 0) return;
  clearTimeout(pendingPaste);
  e.preventDefault();
  await addImageFiles(files, visibleCenter);
}

export function useShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (useUi.getState().switching) return;
      // Tab toggles Edit / Preview anywhere except while typing.
      if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target)) {
        e.preventDefault();
        toggleMode();
        return;
      }
      if (useUi.getState().mode === 'preview') {
        if (e.key === 'Escape') {
          e.preventDefault();
          setMode('edit');
        } else if (e.code === 'KeyG' && !e.metaKey && !e.ctrlKey && !e.altKey) {
          // Guides: section boundaries and the scroll ruler, like ScrollTrigger's markers.
          e.preventDefault();
          useUi.getState().set({ previewGuides: !useUi.getState().previewGuides });
        }
        return;
      }
      if (isTyping(e.target)) return;
      if (handleEditKey(e)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('paste', onPasteEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('paste', onPasteEvent);
    };
  }, []);
}
