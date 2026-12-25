import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Project, Section } from '@mg/schema';
import { intersects, lineCrosses, type Point, type Rect } from '../../model/geometry';
import { ownerIds } from '../../store/selectors';
import { useUi } from '../../store/uiStore';
import { surfaceSize } from '../Canvas/canvasGeom';
import { ElementPanel } from './ElementPanel';
import { SectionPanel } from './SectionPanel';

const WIDTH = 248;
const GAP = 14;
const MARGIN = 8;

/**
 * The small settings panel beside the selection: right of it when there's room,
 * else left, else against the canvas edge. Prefers a place where it covers none of `avoid` (the
 * selection's ghosts) and doesn't lie on their `paths`: further out beside one of those, or higher
 * up or lower down. Kept inside the visible canvas.
 */
export function FloatingPanel({ project, section, anchor, avoid, paths }: { project: Project; section: Section; anchor: Rect | null; avoid: Rect[]; paths: [Point, Point][] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const sectionMode = useUi((s) => ownerIds(s).length === 0);

  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 0;
    if (h !== height) setHeight(h);
  });

  // The panel can also change height without this component rendering (opening Advanced, options
  // that only re-render the fields). flushSync places it before the browser paints the new size.
  const shown = anchor !== null;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => flushSync(() => setHeight(el.offsetHeight)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown]);

  if (!anchor) return null;
  const size = surfaceSize();
  const anchorTop = sectionMode ? Math.max(anchor.y, 0) + 48 : anchor.y;
  const lowest = Math.max(MARGIN, size.height - height - MARGIN);
  const level = Math.max(MARGIN, Math.min(anchorTop, lowest));
  const edge = size.width - WIDTH - MARGIN;
  const sides = [anchor, ...avoid].flatMap((r) => [r.x + r.width + GAP, r.x - GAP - WIDTH]).filter((x) => x >= MARGIN && x <= edge);
  const places = [level, MARGIN, lowest].flatMap((y) => sides.map((x) => ({ x, y, width: WIDTH, height })));
  const clear = places.filter((p) => !avoid.some((r) => intersects(r, p)));
  const free = clear.find((p) => !paths.some(([a, b]) => lineCrosses(a, b, p))) ?? clear.find((p) => p.y === level);
  const beside = sides.find((x) => x === anchor.x + anchor.width + GAP || x === anchor.x - GAP - WIDTH);
  const left = sectionMode ? edge : (free?.x ?? beside ?? edge);
  const top = sectionMode ? level : (free?.y ?? level);

  return (
    <div
      ref={ref}
      className="floating-panel"
      data-testid="floating-panel"
      style={{ left, top, width: WIDTH }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {sectionMode ? <SectionPanel project={project} section={section} /> : <ElementPanel project={project} section={section} />}
    </div>
  );
}
