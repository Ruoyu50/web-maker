import { useEffect, useRef, useState } from 'react';
import { createPlayer, createStageRenderer, type Player } from '@mg/engine';
import type { Project, Section } from '@mg/schema';

export interface PlayerControls {
  hostRef: React.RefObject<HTMLDivElement | null>;
  player: Player | null;
  time: number;
  playing: boolean;
}

/**
 * Draw a section with the engine in player mode and build its timeline. Rebuilt when the
 * section changes; starts playing right away when `autoplay`. Time and play state are read
 * once per frame, so controls stay in sync however the player was driven.
 */
export function usePlayer(project: Project, section: Section, autoplay: boolean): PlayerControls {
  const hostRef = useRef<HTMLDivElement>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const renderer = createStageRenderer(hostRef.current!, 'player');
    renderer.update(section, { tokens: project.tokens, assets: project.assets });
    const p = createPlayer(renderer, section, project);
    setPlayer(p);
    if (autoplay) p.play();
    if (import.meta.env.DEV) Object.assign(window, { __mgPlayer: p });

    let raf = 0;
    const tick = () => {
      setTime(p.time());
      setPlaying(p.isPlaying());
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      p.destroy();
      renderer.destroy();
      setPlayer(null);
    };
  }, [project, section, autoplay]);

  return { hostRef, player, time, playing };
}
