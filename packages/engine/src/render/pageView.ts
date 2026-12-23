import { PHASES, sectionScreens, stageHeight, stageScreens, type Element, type Phase, type Project, type Section } from '@mg/schema';
import { applyMotion, composeVisual, FAR_POSE } from '../motion/compose';
import { applyBox, applyVisual, type StyleContext } from './styles';
import { computeLayout, injectPageCss, type PageLayout, type Pasteboard } from './layout';

export const SECTION_ID_ATTR = 'data-mg-section';
export const ELEMENT_ID_ATTR = 'data-mg-el';

export interface RenderOptions {
  /** Rendered but visually suppressed (e.g. text being edited in an overlay). */
  invisibleIds?: ReadonlySet<string>;
  /**
   * Also drawn as translucent copies where they enter from and leave to (the editor's motion
   * path). The copies show outside the page too, have no element id and ignore the pointer.
   */
  ghostIds?: ReadonlySet<string>;
}

export const GHOST_ATTR = 'data-mg-ghost';
export const GHOST_PHASE_ATTR = 'data-mg-phase';
/** A ghost is always see-through and always visible, but still shows how opaque its pose is. */
export const ghostOpacity = (opacity: number) => 0.2 + 0.35 * opacity;

/**
 * The whole project as one tall page. Used by the editor canvas (in both Edit and Preview)
 * and by the exported page, so they always draw identically.
 */
export interface PageView {
  readonly root: HTMLElement;
  readonly layout: PageLayout;
  /** Render or patch the page. Sections and elements are reused by id. */
  update(project: Project, options?: RenderOptions): void;
  /**
   * Size of the scrolling viewport (window or the editor's scroller), CSS px. With a
   * `pasteboard` the page is smaller than the viewport, with that empty space around it.
   */
  setViewport(width: number, height: number, pasteboard?: Pasteboard): void;
  sectionNode(id: string): HTMLElement | undefined;
  stageNode(id: string): HTMLElement | undefined;
  elementNode(id: string): HTMLElement | undefined;
  destroy(): void;
}

interface SectionEntry {
  section: HTMLElement;
  frame: HTMLElement;
  stage: HTMLElement;
  /** Holds the section's ghosts, unclipped and above the page; only while there are any. */
  ghosts?: { layer: HTMLElement; frame: HTMLElement; stage: HTMLElement };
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

  function ghostFor(el: Element, phase: Phase): HTMLElement {
    const key = `${el.id} ${phase}`;
    usedGhosts.add(key);
    const existing = ghosts.get(key);
    if (existing && existing.type === el.type) return existing.node;
    existing?.node.remove();
    const node = doc.createElement('div');
    node.className = `mg-el mg-el--${el.type}`;
    node.setAttribute(GHOST_ATTR, el.id);
    node.setAttribute(GHOST_PHASE_ATTR, phase);
    ghosts.set(key, { node, type: el.type });
    return node;
  }

  /** The ghosts lie over the section in a frame like its own, so they pin and scroll with it. */
  function renderGhosts(entry: SectionEntry, s: Section, nodes: HTMLElement[]): void {
    if (nodes.length === 0) {
      entry.ghosts?.layer.remove();
      entry.ghosts = undefined;
      return;
    }
    if (!entry.ghosts) {
      const make = (className: string) => Object.assign(doc.createElement('div'), { className });
      entry.ghosts = { layer: make('mg-ghosts'), frame: make('mg-frame'), stage: make('mg-stage') };
      entry.ghosts.layer.setAttribute('aria-hidden', 'true');
      entry.ghosts.frame.appendChild(entry.ghosts.stage);
      entry.ghosts.layer.appendChild(entry.ghosts.frame);
      entry.section.appendChild(entry.ghosts.layer);
    }
    sizeFrame(entry.ghosts.frame, entry.ghosts.stage, s);
    reorder(entry.ghosts.stage, nodes);
  }

  function sizeFrame(frame: HTMLElement, stage: HTMLElement, s: Section): void {
    frame.style.height = `calc(var(--mg-vh) * ${stageScreens(s)})`;
    frame.classList.toggle('mg-frame--pinned', s.pin > 0);
    stage.style.height = `${stageHeight(s)}px`;
  }

  function renderSection(s: Section, ctx: StyleContext, options: RenderOptions): HTMLElement {
    const entry = sectionFor(s.id);
    entry.section.style.background = s.background;
    // A pinned section is a tall wrapper (1 + pin screens) whose one-screen frame sticks to
    // the top of the window while the wrapper scrolls past.
    entry.section.style.height = `calc(var(--mg-vh) * ${sectionScreens(s)})`;
    sizeFrame(entry.frame, entry.stage, s);
    const children: HTMLElement[] = [];
    const ghostNodes: HTMLElement[] = [];
    for (const el of s.elements) {
      const node = nodeFor(el);
      applyBox(node, el);
      applyVisual(node, el, ctx);
      node.style.visibility = options.invisibleIds?.has(el.id) ? 'hidden' : '';
      children.push(node);
      if (!options.ghostIds?.has(el.id)) continue;
      for (const phase of PHASES) {
        const move = el[phase];
        if (!move) continue;
        const ghost = ghostFor(el, phase);
        applyBox(ghost, el);
        applyVisual(ghost, el, ctx);
        applyMotion(ghost, el, composeVisual(el, FAR_POSE[phase]));
        ghost.style.opacity = String(ghostOpacity(move.pose.opacity));
        ghostNodes.push(ghost);
      }
    }
    reorder(entry.stage, children);
    renderGhosts(entry, s, ghostNodes);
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
    setViewport(width, height, pasteboard) {
      layout = computeLayout(width, height, pasteboard);
      root.style.setProperty('--mg-vh', `${layout.screen}px`);
      root.style.setProperty('--mg-s', String(layout.scale));
      root.classList.toggle('mg-page--pasteboard', !!pasteboard);
      root.style.setProperty('--mg-top', `${layout.marginY}px`);
      root.style.padding = pasteboard ? `${layout.marginY}px ${layout.marginX}px` : '';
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
