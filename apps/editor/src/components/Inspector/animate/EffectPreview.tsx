import { useEffect, useRef } from 'react';
import { createPlayer, createStageRenderer } from '@mg/engine';
import {
  createRect,
  createSection,
  createText,
  createTrack,
  type EffectParamValue,
  type FeelParams,
  type Project,
  type Section,
  type TrackKind,
} from '@mg/schema';

const STAGE = { width: 160, height: 90 };
const SCALE = 0.4;
const PAUSE_MS = 350;

interface Props {
  effectId: string;
  kind: TrackKind;
  params: Record<string, EffectParamValue>;
  feel: FeelParams;
  text: boolean;
  project: Project;
  /** Play while true (hover); otherwise show the resting frame. */
  active: boolean;
}

function miniSection({ effectId, kind, params, feel, text }: Props): Section {
  const section = { ...createSection('preview'), stage: { ...STAGE } };
  const el = text
    ? createText({ x: 20, y: 22, width: 120, height: 46, text: 'Aa Bb' })
    : createRect({ x: 50, y: 25, width: 60, height: 40 });
  if (el.type === 'text') Object.assign(el.style, { fontSize: 36, align: 'center', color: '#ffffff', fontWeight: 600 });
  if (el.type === 'rect') Object.assign(el.style, { fill: '#0d99ff', cornerRadius: 6 });
  const track = createTrack(kind, 'unused', effectId);
  track.effect.params = { ...params };
  track.feel = { kind: 'custom', ...feel };
  if (kind === 'out' || kind === 'emphasis') track.timing = { mode: 'exact', offset: 0.3 };
  el.tracks = [track];
  section.elements = [el];
  section.background.color = 'transparent';
  return section;
}

/** A tiny stage that plays one effect with the real engine while hovered. */
export function EffectPreview(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const { effectId, kind, params, feel, text, project, active } = props;
  const key = JSON.stringify([effectId, kind, params, feel, text]);

  useEffect(() => {
    const section = miniSection(props);
    const renderer = createStageRenderer(hostRef.current!, 'player');
    renderer.update(section, { tokens: project.tokens, assets: [] });
    if (!active) return () => renderer.destroy();

    let timer = 0;
    const player = createPlayer(renderer, section, project, {
      onComplete: () => {
        if (kind === 'loop') return;
        timer = window.setTimeout(() => player.restart(), PAUSE_MS);
      },
    });
    player.play();
    return () => {
      window.clearTimeout(timer);
      player.destroy();
      renderer.destroy();
    };
    // `key` captures every input that changes what is drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, active, project.tokens]);

  return (
    <div className="effect-preview" style={{ width: STAGE.width * SCALE, height: STAGE.height * SCALE }}>
      <div ref={hostRef} style={{ transform: `scale(${SCALE})`, transformOrigin: '0 0' }} />
    </div>
  );
}
