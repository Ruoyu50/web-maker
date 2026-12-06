import { useEffect, useLayoutEffect, useRef } from 'react';
import { currentSection, useProject, useCurrentSection } from '../../store/selectors';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { addImages } from '../../store/actions';
import { importImageFiles } from '../../lib/images';
import { selectionBounds } from '../../model/sectionOps';
import { StageView } from './StageView';
import { SelectionOverlay } from './SelectionOverlay';
import { MotionMarkers } from './MotionMarkers';
import { TextEditor } from './TextEditor';
import { ZoomControls } from './ZoomControls';
import { elementIdAt, enterGroupTarget, resolveClickTarget } from './hitTest';
import { startDraw, startMarquee, startMove, startPan } from './gestures';
import { clientToStage, registerViewport, zoomBy, zoomToFit } from './viewport';

export function Canvas() {
  const ref = useRef<HTMLDivElement>(null);
  const project = useProject();
  const section = useCurrentSection();
  const zoom = useUi((s) => s.zoom);
  const panX = useUi((s) => s.panX);
  const panY = useUi((s) => s.panY);
  const tool = useUi((s) => s.tool);
  const spaceHeld = useUi((s) => s.spaceHeld);
  const editingTextId = useUi((s) => s.editingTextId);

  useLayoutEffect(() => {
    registerViewport(ref.current);
    return () => registerViewport(null);
  }, []);

  // Fit the stage whenever the section changes (and on first load).
  const sectionId = section?.id;
  useLayoutEffect(() => {
    zoomToFit(latestSection());
  }, [sectionId]);

  useWheel(ref);

  if (!project || !section) return <main ref={ref} className="canvas" />;

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return;
    const ui = useUi.getState();
    if (e.button === 1 || ui.spaceHeld || ui.tool === 'hand') {
      e.preventDefault();
      return startPan(e);
    }
    if (ui.tool === 'rect' || ui.tool === 'ellipse' || ui.tool === 'text') return startDraw(e, ui.tool);

    const leafId = elementIdAt(e.target);
    const id = leafId && resolveClickTarget(section, leafId, ui.selectedIds, e.metaKey || e.ctrlKey);
    if (id) {
      if (e.shiftKey) {
        ui.toggleSelect(id);
        if (!useUi.getState().selectedIds.includes(id)) return;
      } else if (!ui.selectedIds.includes(id)) {
        ui.select([id]);
      }
      return startMove(e, section);
    }
    // Empty space inside a multi-selection's bounds still drags the selection.
    const bounds = ui.selectedIds.length > 1 ? selectionBounds(section, ui.selectedIds) : null;
    const p = clientToStage(e.clientX, e.clientY);
    if (bounds && !e.shiftKey && p.x >= bounds.x && p.x <= bounds.x + bounds.width && p.y >= bounds.y && p.y <= bounds.y + bounds.height) {
      return startMove(e, section);
    }
    if (!e.shiftKey) ui.select([]);
    startMarquee(e, section, e.shiftKey);
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const leafId = elementIdAt(e.target);
    if (!leafId) return;
    const ui = useUi.getState();
    const child = enterGroupTarget(section, leafId, ui.selectedIds);
    if (child) return ui.select([child]);
    const el = section.elements.find((x) => x.id === leafId);
    if (el?.type === 'text' && !el.locked) ui.set({ selectedIds: [el.id], editingTextId: el.id });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (e.buttons !== 0) return;
    const ui = useUi.getState();
    const leafId = elementIdAt(e.target);
    const id = leafId ? resolveClickTarget(section, leafId, ui.selectedIds, e.metaKey || e.ctrlKey) : null;
    if (id !== ui.hoveredId) ui.set({ hoveredId: id });
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const at = clientToStage(e.clientX, e.clientY);
    addImages(await importImageFiles(e.dataTransfer.files), at);
  };

  const cursor = spaceHeld || tool === 'hand' ? 'grab' : tool === 'move' ? 'default' : 'crosshair';

  return (
    <main
      ref={ref}
      className="canvas"
      data-testid="canvas"
      style={{ cursor }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => useUi.getState().set({ hoveredId: null })}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <div className="canvas__world" style={{ transform: `translate(${panX}px, ${panY}px) scale(${zoom})` }}>
        <StageView project={project} section={section} mode="editor" invisibleId={editingTextId} />
      </div>
      <SelectionOverlay section={section} />
      <MotionMarkers section={section} project={project} />
      {editingTextId && <TextEditor key={editingTextId} section={section} project={project} id={editingTextId} />}
      <ZoomControls onFit={() => zoomToFit(section)} onZoom={(f) => zoomBy(f)} />
    </main>
  );
}

/** The current section as of now (for effects, outside render). */
function latestSection() {
  return currentSection(useDocument.getState().project, useUi.getState().sectionId);
}

/** Ctrl/Cmd + wheel (and trackpad pinch) zooms around the cursor; plain wheel pans. */
function useWheel(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const ui = useUi.getState();
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        zoomBy(Math.exp(-e.deltaY * 0.01), { x: e.clientX - r.left, y: e.clientY - r.top });
      } else {
        ui.set({ panX: ui.panX - e.deltaX, panY: ui.panY - e.deltaY });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ref]);
}
