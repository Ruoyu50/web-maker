import { useLayoutEffect, useMemo, useRef } from 'react';
import { createStageRenderer, type StageRenderer } from '@mg/engine';
import type { Project, Section } from '@mg/schema';

interface Props {
  project: Project;
  section: Section;
  mode: 'editor' | 'player';
  invisibleId?: string | null;
}

/** Hosts the engine's renderer: the canvas draws exactly what the exported page draws. */
export function StageView({ project, section, mode, invisibleId }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<StageRenderer | null>(null);
  const invisibleIds = useMemo(() => new Set(invisibleId ? [invisibleId] : []), [invisibleId]);

  useLayoutEffect(() => {
    const renderer = createStageRenderer(hostRef.current!, mode);
    rendererRef.current = renderer;
    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [mode]);

  useLayoutEffect(() => {
    rendererRef.current?.update(section, { tokens: project.tokens, assets: project.assets, invisibleIds });
  }, [section, project.tokens, project.assets, invisibleIds, mode]);

  return <div ref={hostRef} className="stage-host" data-testid={`stage-${mode}`} />;
}
