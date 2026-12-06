import { createId, type Asset, type Element, type Project, type Section } from '@mg/schema';
import { normalizeGroups, withDescendants } from './sectionOps';

/** What copy puts on the clipboard: roots + descendants (in z-order) and the assets they use. */
export interface ClipboardPayload {
  kind: 'mg-tool/elements';
  elements: Element[];
  assets: Asset[];
}

export function copyElements(project: Project, section: Section, ids: readonly string[]): ClipboardPayload | null {
  const set = new Set(withDescendants(section, ids).map((e) => e.id));
  if (set.size === 0) return null;
  const elements = section.elements.filter((e) => set.has(e.id));
  const assetIds = new Set(
    elements.flatMap((e) => ('style' in e && 'assetId' in e.style ? [e.style.assetId] : [])),
  );
  return {
    kind: 'mg-tool/elements',
    elements: structuredClone(elements),
    assets: project.assets.filter((a) => assetIds.has(a.id)).map((a) => structuredClone(a)),
  };
}

/**
 * Deep copy with fresh element and track ids; parent links are remapped inside the copy.
 * Copied batch tracks form a new batch of their own instead of joining the original one.
 */
export function cloneWithNewIds(elements: readonly Element[]): Element[] {
  const idMap = new Map(elements.map((e) => [e.id, createId('el')]));
  const batchMap = new Map<string, string>();
  const newBatch = (id: string) => batchMap.get(id) ?? batchMap.set(id, createId('batch')).get(id)!;
  return elements.map((e) => {
    const copy = structuredClone(e);
    copy.id = idMap.get(e.id)!;
    copy.parentId = e.parentId ? (idMap.get(e.parentId) ?? e.parentId) : null;
    copy.tracks = copy.tracks.map((t) => ({
      ...t,
      id: createId('trk'),
      stagger: t.stagger?.batchId ? { ...t.stagger, batchId: newBatch(t.stagger.batchId) } : t.stagger,
    }));
    return copy;
  });
}

/**
 * Insert clones of the payload into the section, in front of everything, offset by (dx, dy).
 * Roots whose parent doesn't exist in this section go to the top level. Returns root ids.
 */
export function pasteElements(
  project: Project,
  section: Section,
  payload: ClipboardPayload,
  offset: { dx: number; dy: number },
): string[] {
  for (const asset of payload.assets) {
    if (!project.assets.some((a) => a.id === asset.id)) project.assets.push(structuredClone(asset));
  }
  const clones = cloneWithNewIds(payload.elements);
  const cloneIds = new Set(clones.map((c) => c.id));
  const existing = new Set(section.elements.map((e) => e.id));
  const roots: string[] = [];
  for (const c of clones) {
    c.x += offset.dx;
    c.y += offset.dy;
    if (c.parentId && !cloneIds.has(c.parentId)) {
      const parent = section.elements.find((e) => e.id === c.parentId);
      if (!existing.has(c.parentId) || parent?.type !== 'group') c.parentId = null;
    }
    if (!c.parentId || !cloneIds.has(c.parentId)) roots.push(c.id);
  }
  section.elements.push(...clones);
  normalizeGroups(section);
  return roots;
}
