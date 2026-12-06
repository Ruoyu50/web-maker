import { resolveColor, type Element, type Section } from '@mg/schema';
import { applyBox, applyVisual } from './styles';
import type { RenderContext, RenderMode } from './types';

export const ELEMENT_ID_ATTR = 'data-el-id';

export interface StageRenderer {
  /** The stage box (stage-size pixels, unscaled). */
  readonly stage: HTMLElement;
  /** Render or patch the section. Nodes are reused by element id. */
  update(section: Section, ctx: RenderContext): void;
  getNode(id: string): HTMLElement | undefined;
  destroy(): void;
}

interface NodeEntry {
  node: HTMLElement;
  type: Element['type'];
}

/**
 * Keyed DOM renderer for one section. Used by the editor canvas, the editor preview,
 * and the exported page so they always draw identically.
 */
export function createStageRenderer(host: HTMLElement, mode: RenderMode): StageRenderer {
  const doc = host.ownerDocument;
  const stage = doc.createElement('div');
  stage.className = 'mg-stage';
  stage.style.position = 'relative';
  stage.style.overflow = mode === 'player' ? 'hidden' : 'visible';
  host.appendChild(stage);
  const nodes = new Map<string, NodeEntry>();

  function nodeFor(el: Element): HTMLElement {
    const existing = nodes.get(el.id);
    if (existing && existing.type === el.type) return existing.node;
    existing?.node.remove();
    const node = doc.createElement('div');
    node.className = `mg-el mg-el--${el.type}`;
    node.setAttribute(ELEMENT_ID_ATTR, el.id);
    nodes.set(el.id, { node, type: el.type });
    return node;
  }

  function update(section: Section, ctx: RenderContext): void {
    stage.style.width = `${section.stage.width}px`;
    stage.style.height = `${section.stage.height}px`;
    stage.style.background = resolveColor(section.background.color, ctx.tokens);

    const byId = new Map(section.elements.map((e) => [e.id, e]));
    const visible =
      mode === 'player' ? section.elements.filter((e) => !isHiddenDeep(e, byId)) : section.elements;
    const keep = new Set(visible.map((e) => e.id));
    for (const [id, entry] of nodes) {
      if (!keep.has(id)) {
        entry.node.remove();
        nodes.delete(id);
      }
    }

    // Desired child order per container (stage or group node), back to front.
    const containers = new Map<HTMLElement, HTMLElement[]>([[stage, []]]);
    for (const el of visible) {
      const node = nodeFor(el);
      const parent = el.parentId ? byId.get(el.parentId) : undefined;
      applyBox(node, el, parent);
      applyVisual(node, el, ctx);
      applyEditorState(node, el, mode, ctx);
      const container = parent ? nodeFor(parent) : stage;
      if (!containers.has(container)) containers.set(container, []);
      containers.get(container)!.push(node);
    }
    for (const [container, children] of containers) reorder(container, children);
  }

  return {
    stage,
    update,
    getNode: (id) => nodes.get(id)?.node,
    destroy() {
      stage.remove();
      nodes.clear();
    },
  };
}

function applyEditorState(node: HTMLElement, el: Element, mode: RenderMode, ctx: RenderContext) {
  node.style.display = el.hidden ? 'none' : '';
  node.style.visibility = ctx.invisibleIds?.has(el.id) ? 'hidden' : '';
  // pointer-events inherits, so a locked group also shields its children.
  node.style.pointerEvents = mode === 'editor' && el.locked ? 'none' : '';
}

function isHiddenDeep(el: Element, byId: Map<string, Element>): boolean {
  for (let cur: Element | undefined = el; cur; cur = cur.parentId ? byId.get(cur.parentId) : undefined) {
    if (cur.hidden) return true;
  }
  return false;
}

/** Put element children of `container` in the given order, leaving non-element children alone. */
function reorder(container: HTMLElement, desired: HTMLElement[]) {
  const current = Array.from(container.children).filter((c) => c.hasAttribute(ELEMENT_ID_ATTR));
  if (current.length === desired.length && current.every((c, i) => c === desired[i])) return;
  for (const node of desired) container.appendChild(node);
}
