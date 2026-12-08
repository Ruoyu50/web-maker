import { sectionScreens, stageHeight, stageScreens, type Element, type Project, type Section } from '@mg/schema';
import { applyMotion, composeVisual, START_POSE } from '../motion/compose';
import { applyBox, applyVisual, type StyleContext } from './styles';
import { computeLayout, injectPageCss, type PageLayout } from './layout';

export const SECTION_ID_ATTR = 'data-mg-section';
export const ELEMENT_ID_ATTR = 'data-mg-el';

export interface RenderOptions {
  /** Rendered but visually suppressed (e.g. text being edited in an overlay). */
  invisibleIds?: ReadonlySet<string>;
  /** Drawn in their "Move while scrolling" start pose instead of their normal pose. */
  posedIds?: ReadonlySet<string>;
  /**
   * Also drawn as a translucent copy in their start pose, behind everything (the editor's
   * motion path). The copy has no element id and ignores the pointer.
   */
  ghostIds?: ReadonlySet<string>;
}

export const GHOST_ATTR = 'data-mg-ghost';
/** Opacity of a start-pose ghost, whatever the start pose's own opacity. */
export const GHOST_OPACITY = 0.35;

/**
 * The whole project as one tall page. Used by the editor canvas (in both Edit and Preview)
 * and by the exported page, so they always draw identically.
 */
export interface PageView {
  readonly root: HTMLElement;
  readonly layout: PageLayout;
  /** Render or patch the page. Sections and elements are reused by id. */
  update(project: Project, options?: RenderOptions): void;
  /** Size of the scrolling viewport (window or the editor's scroller), CSS px. */
  setViewport(width: number, height: number): void;
  sectionNode(id: string): HTMLElement | undefined;
  stageNode(id: string): HTMLElement | undefined;
  elementNode(id: string): HTMLElement | undefined;
  destroy(): void;
}

interface SectionEntry {
  section: HTMLElement;
  frame: HTMLElement;
  stage: HTMLElement;
}

interface NodeEntry {
  node: HTMLElement;
  type: Element['type'];
}

export function createPageView(host: HTMLElement): PageView {
  const doc = host.ownerDocument;
  injectPageCss(doc);
  const root = doc.createElement('div');
  root.className = 'mg-page';
  host.appendChild(root);

  const sections = new Map<string, SectionEntry>();
  const nodes = new Map<string, NodeEntry>();
  const ghosts = new Map<string, NodeEntry>();
  const usedGhosts = new Set<string>();
  let layout = computeLayout(1, 1);

  function sectionFor(id: string): SectionEntry {
    const existing = sections.get(id);
    if (existing) return existing;
    const section = doc.createElement('section');
    section.className = 'mg-section';
    section.setAttribute(SECTION_ID_ATTR, id);
    const frame = doc.createElement('div');
    frame.className = 'mg-frame';
    const stage = doc.createElement('div');
    stage.className = 'mg-stage';
    frame.appendChild(stage);
    section.appendChild(frame);
    const entry = { section, frame, stage };
    sections.set(id, entry);
    return entry;
  }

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

  function ghostFor(el: Element): HTMLElement {
    const existing = ghosts.get(el.id);
    if (existing && existing.type === el.type) return existing.node;
    existing?.node.remove();
    const node = doc.createElement('div');
    node.className = `mg-el mg-el--${el.type}`;
    node.setAttribute(GHOST_ATTR, el.id);
    node.setAttribute('aria-hidden', 'true');
    node.style.pointerEvents = 'none';
    ghosts.set(el.id, { node, type: el.type });
    return node;
  }

  function renderSection(s: Section, ctx: StyleContext, options: RenderOptions): HTMLElement {
    const entry = sectionFor(s.id);
    entry.section.style.background = s.background;
    // A pinned section is a tall wrapper (1 + pin screens) whose one-screen frame sticks to
    // the top of the window while the wrapper scrolls past.
    entry.section.style.height = `calc(var(--mg-vh) * ${sectionScreens(s)})`;
    entry.frame.style.height = `calc(var(--mg-vh) * ${stageScreens(s)})`;
    entry.frame.classList.toggle('mg-frame--pinned', s.pin > 0);
    entry.stage.style.height = `${stageHeight(s)}px`;
    const children: HTMLElement[] = [];
    const behind: HTMLElement[] = [];
    for (const el of s.elements) {
      const node = nodeFor(el);
      applyBox(node, el);
      applyVisual(node, el, ctx);
      if (el.move && options.posedIds?.has(el.id)) applyMotion(node, el, composeVisual(el, START_POSE));
      node.style.visibility = options.invisibleIds?.has(el.id) ? 'hidden' : '';
      children.push(node);
      if (el.move && options.ghostIds?.has(el.id)) {
        const ghost = ghostFor(el);
        applyBox(ghost, el);
        applyVisual(ghost, el, ctx);
        applyMotion(ghost, el, composeVisual(el, START_POSE));
        ghost.style.opacity = String(GHOST_OPACITY);
        behind.push(ghost);
        usedGhosts.add(el.id);
      }
    }
    reorder(entry.stage, [...behind, ...children]);
    return entry.section;
  }

  function update(project: Project, options: RenderOptions = {}): void {
    const ctx: StyleContext = { type: project.type, assets: project.assets };
    const keepSections = new Set(project.sections.map((s) => s.id));
    const keepNodes = new Set(project.sections.flatMap((s) => s.elements.map((e) => e.id)));
    for (const [id, entry] of sections) {
      if (!keepSections.has(id)) {
        entry.section.remove();
        sections.delete(id);
      }
    }
    for (const [id, entry] of nodes) {
      if (!keepNodes.has(id)) {
        entry.node.remove();
        nodes.delete(id);
      }
    }
    usedGhosts.clear();
    reorder(root, project.sections.map((s) => renderSection(s, ctx, options)));
    // Drop the ghosts not drawn this time.
    for (const [id, entry] of ghosts) {
      if (!usedGhosts.has(id)) {
        entry.node.remove();
        ghosts.delete(id);
      }
    }
  }

  return {
    root,
    get layout() {
      return layout;
    },
    update,
    setViewport(width, height) {
      layout = computeLayout(width, height);
      root.style.setProperty('--mg-vh', `${layout.screen}px`);
      root.style.setProperty('--mg-s', String(layout.scale));
    },
    sectionNode: (id) => sections.get(id)?.section,
    stageNode: (id) => sections.get(id)?.stage,
    elementNode: (id) => nodes.get(id)?.node,
    destroy() {
      root.remove();
      sections.clear();
      nodes.clear();
      ghosts.clear();
    },
  };
}

/** Put the children in the given order, touching the DOM only when it differs. */
function reorder(container: HTMLElement, desired: HTMLElement[]) {
  const current = Array.from(container.children);
  if (current.length === desired.length && current.every((c, i) => c === desired[i])) return;
  for (const node of desired) container.appendChild(node);
}
