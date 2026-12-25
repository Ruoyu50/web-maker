import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPageView, createScrollPlayer, GHOST_ATTR, prefersReducedMotion, type PageView, type ScrollPlayer } from '@mg/engine';
import type { Project } from '@mg/schema';
import { hintId, shownIds, useProject } from '../../store/selectors';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { clearSelection, editText, selectSection } from '../../store/actions';
import { addImageFiles } from '../../lib/addImageFiles';
import { sectionOf } from '../../model/sectionOps';
import { Overlay } from './Overlay';
import { PreviewGuides } from './PreviewGuides';
import { TextEditor } from './TextEditor';
import { clientToStage, elementIdAt, fitPage, nearestSection, registerCanvas, restorePendingScroll, sectionAt } from './canvasGeom';
import { startDraw, startMarquee, startPress } from './gestures';
import { notifyCanvasChanged } from './useCanvasTick';

/**
 * The canvas IS the page: the engine renders every section into one vertical scroller.
 * Edit and Preview show the same DOM; Edit adds the overlay and pointer editing.
 */
export function Canvas() {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<PageView | null>(null);
  const project = useProject();
  const mode = useUi((s) => s.mode);
  const tool = useUi((s) => s.tool);
  const editingTextId = useUi((s) => s.editingTextId);
  /** Elements whose Enter and Leave ghosts are on show (joined, so it only changes when they do). */
  const ghostKey = useUi((s) => shownIds(s).join(' '));
  const hint = useUi(hintId);
  const previewGuides = useUi((s) => s.previewGuides);
  const playerRef = useRef<ScrollPlayer | null>(null);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current!;
    const view = createPageView(scroller);
    viewRef.current = view;
    registerCanvas(view, scroller, surfaceRef.current);
    const fit = () => {
      fitPage();
      restorePendingScroll();
      playerRef.current?.refresh();
      notifyCanvasChanged();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(scroller);
    scroller.addEventListener('scroll', notifyCanvasChanged, { passive: true });
    return () => {
      ro.disconnect();
      scroller.removeEventListener('scroll', notifyCanvasChanged);
      registerCanvas(null, null, null);
      view.destroy();
    };
  }, []);

  // Edit ↔ Preview changes the canvas size: re-fit now and put the scroll position back.
  useLayoutEffect(() => {
    fitPage();
    restorePendingScroll();
    notifyCanvasChanged();
  }, [mode]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || !project) return;
    const edit = mode === 'edit';
    view.update(project, {
      invisibleIds: editingTextId ? new Set([editingTextId]) : undefined,
      // Motion path: a selected (or, faintly, hovered) element also shows where it enters from and leaves to.
      ghostIds: edit ? new Set([...ghostKey.split(' '), hint ?? '']) : undefined,
    });
    for (const ghost of view.root.querySelectorAll(`[${GHOST_ATTR}]`)) ghost.classList.toggle('ghost--hint', ghost.getAttribute(GHOST_ATTR) === hint);
    syncTextHeights(project, view);
    notifyCanvasChanged();
  }, [project, editingTextId, mode, ghostKey, hint]);

  // Preview plays the scroll behaviors; leaving it puts every element back in its normal pose.
  useLayoutEffect(() => {
    const view = viewRef.current;
    const scroller = scrollerRef.current;
    if (mode !== 'preview' || !view || !scroller || !project) return;
    const player = createScrollPlayer(view, project, { scroller, reducedMotion: prefersReducedMotion() });
    playerRef.current = player;
    return () => {
      playerRef.current = null;
      player.destroy();
    };
  }, [mode, project]);

  useEffect(() => {
    if (mode === 'preview') scrollerRef.current?.focus();
  }, [mode]);

  const editing = mode === 'edit';

  const onPointerDown = (e: React.PointerEvent) => {
    const doc = useDocument.getState().project;
    if (!editing || e.button !== 0 || !doc) return;
    const ui = useUi.getState();
    const sectionId = sectionAt(e.clientX, e.clientY);
    if (ui.tool !== 'move') return sectionId ? startDraw(e, ui.tool, sectionId) : undefined;

    const id = elementIdAt(e.target);
    const owner = id ? sectionOf(doc, id) : undefined;
    if (id && owner) return startPress(e, owner, [{ id, phase: 'home' }]);

    // Empty space (also above or below the page).
    ui.set({ editingTextId: null });
    startMarquee(e, sectionId ?? nearestSection(e.clientY), () => {
      if (e.shiftKey) return;
      if (sectionId) selectSection(sectionId);
      else clearSelection();
    });
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    if (editing) editText(elementIdAt(e.target));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!editing || e.buttons !== 0) return;
    const id = elementIdAt(e.target);
    if (id !== useUi.getState().hoveredId) useUi.getState().set({ hoveredId: id });
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const sectionId = sectionAt(e.clientX, e.clientY);
    if (!editing || !sectionId) return;
    const at = { sectionId, ...clientToStage(sectionId, e.clientX, e.clientY) };
    await addImageFiles(e.dataTransfer.files, () => at);
  };

  return (
    <main ref={surfaceRef} className={`canvas canvas--${mode}`} data-testid="canvas">
      <div
        ref={scrollerRef}
        className="canvas__scroller"
        data-testid="page-scroller"
        tabIndex={-1}
        style={{ cursor: editing && tool !== 'move' ? 'crosshair' : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerLeave={() => editing && useUi.getState().set({ hoveredId: null })}
        onDoubleClick={onDoubleClick}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
      />
      {editing && project && <Overlay project={project} />}
      {!editing && previewGuides && project && <PreviewGuides project={project} />}
      {editing && project && editingTextId && <TextEditor key={editingTextId} project={project} id={editingTextId} />}
    </main>
  );
}

/** Text boxes grow with their text: copy the rendered height into the model (no undo step). */
function syncTextHeights(project: Project, view: PageView) {
  const changes: { sectionId: string; id: string; height: number }[] = [];
  for (const s of project.sections) {
    for (const el of s.elements) {
      if (el.type !== 'text') continue;
      const h = view.elementNode(el.id)?.offsetHeight;
      if (h && Math.abs(h - el.height) > 0.5) changes.push({ sectionId: s.id, id: el.id, height: h });
    }
  }
  if (changes.length === 0) return;
  useDocument.getState().amend((p) => {
    for (const c of changes) {
      const el = p.sections.find((s) => s.id === c.sectionId)?.elements.find((e) => e.id === c.id);
      if (el) el.height = c.height;
    }
  });
}
