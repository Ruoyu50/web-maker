import { useEffect, useRef } from 'react';
import type { Project } from '@mg/schema';
import { deleteElements, sectionOf } from '../../model/sectionOps';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';
import { stageRectToSurface } from './canvasGeom';
import { useCanvasTick } from './useCanvasTick';

/**
 * In-place text editing: a textarea laid over the (hidden) text element.
 * The whole edit is one undo step; emptying the text deletes the element.
 */
export function TextEditor({ project, id }: { project: Project; id: string }) {
  useCanvasTick();
  const ref = useRef<HTMLTextAreaElement>(null);
  const section = sectionOf(project, id);
  const el = section?.elements.find((e) => e.id === id);

  useEffect(() => {
    useDocument.getState().beginGesture();
    ref.current?.focus();
    ref.current?.select();
    return () => finish();
  }, []);

  if (!section || el?.type !== 'text') return null;
  const box = stageRectToSurface(section.id, el);
  if (!box) return null;
  const scale = box.width / el.width;
  const role = project.type[el.style.role];

  const setText = (text: string) =>
    useDocument.getState().updateGesture((p) => {
      const target = sectionOf(p, id)?.elements.find((e) => e.id === id);
      if (target?.type === 'text') target.style.text = text;
    });

  return (
    <textarea
      ref={ref}
      className="text-editor"
      data-testid="text-editor"
      value={el.style.text}
      spellCheck={false}
      onChange={(e) => setText(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={() => useUi.getState().set({ editingTextId: null })}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          useUi.getState().set({ editingTextId: null });
        }
      }}
      style={{
        left: box.x,
        top: box.y,
        width: box.width,
        height: box.height,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
        fontFamily: project.type.family,
        fontSize: role.size * scale,
        fontWeight: role.weight,
        lineHeight: role.lineHeight,
        letterSpacing: `${role.letterSpacing}em`,
        color: el.style.color,
        textAlign: el.style.align,
      }}
    />
  );

  function finish() {
    const doc = useDocument.getState();
    const owner = doc.project && sectionOf(doc.project, id);
    const current = owner?.elements.find((e) => e.id === id);
    if (owner && current?.type === 'text' && current.style.text.trim() === '') {
      doc.updateGesture((p) => {
        const s = p.sections.find((x) => x.id === owner.id);
        if (s) deleteElements(s, [id]);
      });
    }
    doc.endGesture();
  }
}
