import { useEffect, useState } from 'react';
import type { Project, Section } from '@mg/schema';
import { useCurrentSection, useProject } from '../../store/selectors';
import { useUi } from '../../store/uiStore';
import { PagePreview } from './PagePreview';
import { PlaybackBar } from './PlaybackBar';
import { usePlayer } from './usePlayer';

const close = () => useUi.getState().set({ previewOpen: false });

/**
 * Full-window preview, played by the engine exactly as exported.
 * Page: the whole project, scrolling, with each section's template.
 * This section: the current section's timeline, with play / pause and a scrubber.
 */
export function PreviewOverlay() {
  const project = useProject();
  const section = useCurrentSection();
  const mode = useUi((s) => s.previewMode);
  if (!project || !section) return null;

  return (
    <div className="preview" data-testid="preview-overlay">
      {mode === 'page' ? <PageMode project={project} section={section} /> : <SectionPreview project={project} section={section} />}
      <div className="preview__top">
        <div className="segmented" role="group" aria-label="Preview">
          {(['page', 'section'] as const).map((m) => (
            <button key={m} className={mode === m ? 'is-active' : ''} aria-pressed={mode === m} data-testid={`preview-mode-${m}`} onClick={() => useUi.getState().set({ previewMode: m })}>
              {m === 'page' ? 'Page' : 'This section'}
            </button>
          ))}
        </div>
        <button className="btn" onClick={close}>
          Close (Esc)
        </button>
      </div>
    </div>
  );
}

function PageMode({ project, section }: { project: Project; section: Section }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  return (
    <>
      <PagePreview project={project} sectionId={section.id} onClose={close} />
      <p className="preview__hint">Scroll, click and use ← → as a visitor would. Each section plays with its own template.</p>
    </>
  );
}

function SectionPreview({ project, section }: { project: Project; section: Section }) {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight - 56 });
  const { hostRef, player, time, playing } = usePlayer(project, section, true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      } else if (e.key === ' ' && player) {
        e.preventDefault();
        if (player.isPlaying()) player.pause();
        else player.play();
      }
    };
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight - 56 });
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
    };
  }, [player]);

  const scale = Math.min(size.w / section.stage.width, size.h / section.stage.height);

  return (
    <>
      <div className="preview__stage" style={{ width: section.stage.width * scale, height: section.stage.height * scale }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          <div ref={hostRef} className="stage-host" data-testid="stage-player" />
        </div>
      </div>
      {player && <PlaybackBar player={player} time={time} playing={playing} />}
    </>
  );
}
