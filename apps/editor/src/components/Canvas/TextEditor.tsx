import { useEffect, useRef } from 'react';
import { resolveColor, resolveFont, type Project, type Section } from '@mg/schema';
import { deleteElements } from '../../model/sectionOps';
import { editSectionGesture } from '../../store/actions';
import { useDocument } from '../../store/documentStore';
import { useUi } from '../../store/uiStore';

interface Props {
  section: Section;
  project: Project;
  id: string;
}

/**
 * In-place text editing: a textarea laid over the (hidden) text element.
 * The whole edit is one undo step; emptying the text deletes the element.
 */
export function TextEditor({ section, project, id }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const zoom = useUi((s) => s.zoom);
  const panX = useUi((s) => s.panX);
  const panY = useUi((s) => s.panY);
  const el = section.elements.find((e) => e.id === id);

  useEffect(() => {
    useDocument.getState().beginGesture();
    ref.current?.focus();
    ref.current?.select();
    return () => finish();
  }, []);

  if (!el || el.type !== 'text') return null;
  const st = el.style;

  const setText = (text: string) =>
    editSectionGesture((s) => {
      const target = s.elements.find((e) => e.id === id);
      if (target?.type === 'text') target.style.text = text;
    });

  return (
    <textarea
      ref={ref}
      className="text-editor"
      data-testid="text-editor"
      value={st.text}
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
        left: el.x * zoom + panX,
        top: el.y * zoom + panY,
        width: el.width * zoom,
        height: el.height * zoom,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
        fontFamily: resolveFont(st.fontFamily, project.tokens),
        fontSize: st.fontSize * zoom,
        fontWeight: st.fontWeight,
        lineHeight: st.lineHeight,
        letterSpacing: st.letterSpacing * zoom,
        color: resolveColor(st.color, project.tokens),
        textAlign: st.align,
      }}
    />
  );

  function finish() {
    const doc = useDocument.getState();
    const current = doc.project?.sections.find((s) => s.id === section.id)?.elements.find((e) => e.id === id);
    if (current?.type === 'text' && current.style.text.trim() === '') {
      editSectionGesture((s) => deleteElements(s, [id]));
    }
    doc.endGesture();
  }
}
