import { Fragment } from 'react';
import { pageMap, type Project } from '@mg/schema';
import { getView, sectionRectOnSurface } from './canvasGeom';
import { useCanvasTick } from './useCanvasTick';

/**
 * Preview's guides (G), like ScrollTrigger's markers: a line where each section starts and,
 * for a pinned section, a dashed line where it lets go. The lines scroll with the page; a
 * section's line reaching the top of the window is the moment that section's scroll begins.
 */
export function PreviewGuides({ project }: { project: Project }) {
  useCanvasTick();
  const map = pageMap(project.sections);
  const screen = getView()?.layout.screen ?? 0;
  return (
    <div className="preview-guides" data-testid="preview-guides" aria-hidden="true">
      {project.sections.map((s, i) => {
        const band = sectionRectOnSurface(s.id);
        if (!band) return null;
        return (
          <Fragment key={s.id}>
            <div className="preview-guides__line" style={{ top: band.y }} data-testid="preview-guide">
              <span>
                {s.name} · starts at {fmt(map.starts[i]!)}
                {s.pin > 0 && ` · pinned for ${fmt(s.pin)}`}
              </span>
            </div>
            {s.pin > 0 && (
              <div className="preview-guides__line preview-guides__line--pin" style={{ top: band.y + s.pin * screen }}>
                <span>{s.name} lets go</span>
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);
