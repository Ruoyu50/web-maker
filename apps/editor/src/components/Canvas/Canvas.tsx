import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPageView, createScrollPlayer, prefersReducedMotion, type PageView, type ScrollPlayer } from '@mg/engine';
import type { Project } from '@mg/schema';
import { useProject } from '../../store/selectors';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { addImages, selectSection } from '../../store/actions';
import { importImageFiles } from '../../lib/images';
import { sectionOf, selectionBounds } from '../../model/sectionOps';
import { Overlay } from './Overlay';
import { PreviewGuides } from './PreviewGuides';
import { TextEditor } from './TextEditor';
import { clientToStage, elementIdAt, registerCanvas, restorePendingScroll, sectionAt } from './canvasGeom';
import { startDraw, startMarquee, startMove } from './gestures';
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
  const poseEdit = useUi((s) => s.poseEdit);
  const selectedIds = useUi((s) => s.selectedIds);
  const previewGuides = useUi((s) => s.previewGuides);
  const playerRef = useRef<ScrollPlayer | null>(null);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current!;
    const view = createPageView(scroller);
    viewRef.current = view;
    registerCanvas(view, scroller, surfaceRef.current);
    const fit = () => {
      view.setViewport(scroller.clientWidth, scroller.clientHeight);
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
    const scroller = scrollerRef.current!;
    viewRef.current?.setViewport(scroller.clientWidth, scroller.clientHeight);
    restorePendingScroll();
    notifyCanvasChanged();
  }, [mode]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || !project) return;
    const edit = mode === 'edit';
    view.update(project, {
      invisibleIds: editingTextId ? new Set([editingTextId]) : undefined,
      posedIds: edit && poseEdit ? new Set(selectedIds) : undefined,
      // Motion path: a selected moving element also shows its start pose as a ghost.
      ghostIds: edit && !poseEdit ? new Set(selectedIds) : undefined,
    });
    syncTextHeights(project, view);
    notifyCanvasChanged();
  }, [project, editingTextId, mode, poseEdit, selectedIds]);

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
    if (!sectionId) return;
    if (ui.tool !== 'move') return startDraw(e, ui.tool, sectionId);

    const id = elementIdAt(e.target);
    const owner = id ? sectionOf(doc, id) : undefined;
    if (id && owner) {
      const sameSection = owner.id === ui.sectionId;
      if (e.shiftKey && sameSection) {
        ui.toggleSelect(id);
        if (!useUi.getState().selectedIds.includes(id)) return;
      } else if (!(sameSection && ui.selectedIds.includes(id))) {
        ui.select([id], owner.id);
      }
      return startMove(e, owner);
    }

    // Empty space inside a multi-selection's bounds still drags the selection.
    const section = doc.sections.find((s) => s.id === sectionId)!;
    if (ui.sectionId === sectionId && ui.selectedIds.length > 1 && !e.shiftKey) {
      const b = selectionBounds(section, ui.selectedIds);
      const p = clientToStage(sectionId, e.clientX, e.clientY);
      if (b && p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height) return startMove(e, section);
    }
    if (!e.shiftKey || ui.sectionId !== sectionId) selectSection(sectionId);
    startMarquee(e, sectionId, e.shiftKey);
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const doc = useDocument.getState().project;
    const id = editing && doc ? elementIdAt(e.target) : null;
    const owner = id && doc ? sectionOf(doc, id) : undefined;
    const el = owner?.elements.find((x) => x.id === id);
    if (owner && el?.type === 'text') useUi.getState().set({ sectionId: owner.id, selectedIds: [el.id], editingTextId: el.id });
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
    addImages(await importImageFiles(e.dataTransfer.files), at);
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
