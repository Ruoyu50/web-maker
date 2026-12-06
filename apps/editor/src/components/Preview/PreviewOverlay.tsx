import { useEffect, useState } from 'react';
import { useCurrentSection, useProject } from '../../store/selectors';
import { useUi } from '../../store/uiStore';
import { StageView } from '../Canvas/StageView';

/** Full-window preview of the current section, drawn by the engine in player mode. */
export function PreviewOverlay() {
  const project = useProject();
  const section = useCurrentSection();
  const close = () => useUi.getState().set({ previewOpen: false });
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  if (!project || !section) return null;
  const scale = Math.min(size.w / section.stage.width, size.h / section.stage.height);

  return (
    <div className="preview" data-testid="preview-overlay">
      <div
        className="preview__stage"
        style={{ width: section.stage.width * scale, height: section.stage.height * scale }}
      >
        <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          <StageView project={project} section={section} mode="player" />
        </div>
      </div>
      <button className="btn preview__close" onClick={close}>Close (Esc)</button>
    </div>
  );
}
