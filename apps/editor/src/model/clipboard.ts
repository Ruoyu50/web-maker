import { createId, type Asset, type Element, type Project, type Section } from '@mg/schema';

/** What copy puts on the clipboard: the elements (in z-order) and the images they use. */
export interface ClipboardPayload {
  kind: 'mg-tool/elements';
  elements: Element[];
  assets: Asset[];
}

export function copyElements(project: Project, section: Section, ids: readonly string[]): ClipboardPayload | null {
  const set = new Set(ids);
  const elements = section.elements.filter((e) => set.has(e.id));
  if (elements.length === 0) return null;
  const assetIds = new Set(elements.flatMap((e) => (e.type === 'image' ? [e.style.assetId] : [])));
  return {
    kind: 'mg-tool/elements',
    elements: structuredClone(elements),
    assets: project.assets.filter((a) => assetIds.has(a.id)).map((a) => structuredClone(a)),
  };
}

/** Insert copies with fresh ids in front of everything, offset by (dx, dy). Returns the new ids. */
export function pasteElements(
  project: Project,
  section: Section,
  payload: ClipboardPayload,
  offset: { dx: number; dy: number },
): string[] {
  for (const asset of payload.assets) {
    if (!project.assets.some((a) => a.id === asset.id)) project.assets.push(structuredClone(asset));
  }
  const clones = payload.elements.map((e) => ({
    ...structuredClone(e),
    id: createId('el'),
    x: e.x + offset.dx,
    y: e.y + offset.dy,
  }));
  section.elements.push(...clones);
  return clones.map((c) => c.id);
}
