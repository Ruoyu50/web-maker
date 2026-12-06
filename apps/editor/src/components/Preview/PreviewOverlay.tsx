import { useEffect, useState } from 'react';
import type { Project, Section } from '@mg/schema';
import { useCurrentSection, useProject } from '../../store/selectors';
import { useUi } from '../../store/uiStore';
import { PlaybackBar } from './PlaybackBar';
import { usePlayer } from './usePlayer';

/** Full-window preview of the current section, played by the engine exactly as exported. */
export function PreviewOverlay() {
  const project = useProject();
  const section = useCurrentSection();
  if (!project || !section) return null;
  return <Preview project={project} section={section} />;
}

function Preview({ project, section }: { project: Project; section: Section }) {
  const close = () => useUi.getState().set({ previewOpen: false });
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
    <div className="preview" data-testid="preview-overlay">
      <div className="preview__stage" style={{ width: section.stage.width * scale, height: section.stage.height * scale }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          <div ref={hostRef} className="stage-host" data-testid="stage-player" />
        </div>
      </div>
      {player && <PlaybackBar player={player} time={time} playing={playing} />}
      <button className="btn preview__close" onClick={close}>
        Close (Esc)
      </button>
    </div>
  );
}
