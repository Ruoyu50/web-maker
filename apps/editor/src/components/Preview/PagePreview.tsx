import { useEffect, useRef } from 'react';
import type { Project } from '@mg/schema';

interface Props {
  project: Project;
  /** Start scrolled to this section. */
  sectionId: string;
  onClose(): void;
}

const PLAY_URL = `${import.meta.env.BASE_URL}play.html`;

/**
 * The whole project as a visitor sees it: play.html (engine + GSAP, no editor code) in an
 * iframe, so templates scroll the iframe's own window exactly like the exported page.
 */
export function PagePreview({ project, sectionId, onClose }: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const win = frameRef.current?.contentWindow;
      if (!win || e.source !== win || e.origin !== location.origin) return;
      if (e.data?.type === 'mg:ready') win.postMessage({ type: 'mg:load', project, options: { sectionId } }, location.origin);
      if (e.data?.type === 'mg:close') onClose();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [project, sectionId, onClose]);

  return <iframe ref={frameRef} className="preview__page" src={PLAY_URL} title="Page preview" data-testid="page-preview" />;
}
