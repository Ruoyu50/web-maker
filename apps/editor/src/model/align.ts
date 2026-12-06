import { topmostIds, type Section } from '@mg/schema';
import { unionRects, type Rect } from './geometry';
import { elementBounds, getElements } from './sectionOps';
import { moveElements } from './transform';

export type AlignOp = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';

/**
 * Align to the selection's bounds, or to the stage when a single item is selected
 * (like Figma aligning to the parent frame).
 */
export function alignElements(section: Section, ids: readonly string[], op: AlignOp): void {
  const roots = getElements(section, topmostIds(section, ids));
  if (roots.length === 0) return;
  const ref: Rect =
    roots.length === 1
      ? { x: 0, y: 0, width: section.stage.width, height: section.stage.height }
      : unionRects(roots.map(elementBounds))!;
  for (const el of roots) {
    const b = elementBounds(el);
    let dx = 0;
    let dy = 0;
    if (op === 'left') dx = ref.x - b.x;
    if (op === 'right') dx = ref.x + ref.width - (b.x + b.width);
    if (op === 'hcenter') dx = ref.x + ref.width / 2 - (b.x + b.width / 2);
    if (op === 'top') dy = ref.y - b.y;
    if (op === 'bottom') dy = ref.y + ref.height - (b.y + b.height);
    if (op === 'vcenter') dy = ref.y + ref.height / 2 - (b.y + b.height / 2);
    if (dx || dy) moveElements(section, [el.id], dx, dy);
  }
}

/** Equal gaps between 3+ items along an axis; the outermost items stay put. */
export function distributeElements(section: Section, ids: readonly string[], axis: 'horizontal' | 'vertical'): void {
  const roots = getElements(section, topmostIds(section, ids));
  if (roots.length < 3) return;
  const pos = axis === 'horizontal' ? 'x' : 'y';
  const size = axis === 'horizontal' ? 'width' : 'height';
  const items = roots
    .map((el) => ({ el, b: elementBounds(el) }))
    .sort((a, b) => a.b[pos] - b.b[pos]);
  const first = items[0]!.b;
  const span = Math.max(...items.map((i) => i.b[pos] + i.b[size])) - first[pos];
  const total = items.reduce((sum, i) => sum + i.b[size], 0);
  const gap = (span - total) / (items.length - 1);
  let cursor = first[pos];
  for (const { el, b } of items) {
    const delta = cursor - b[pos];
    if (delta) moveElements(section, [el.id], pos === 'x' ? delta : 0, pos === 'y' ? delta : 0);
    cursor += b[size] + gap;
  }
}
