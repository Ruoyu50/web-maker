/*
 * Entry of the exported page's script. Bundled with GSAP into one classic (non-module) script
 * that is inlined in the HTML file (see html.ts). It reads the page data from the JSON
 * <script>, renders it with the same page view the editor uses, and plays it with the same
 * scroll player as the editor's Preview, so the file scrolls exactly like Preview.
 */
import type { Project } from '@mg/schema';
import { createScrollPlayer, prefersReducedMotion, type ScrollPlayer } from '../player/scrollPlayer';
import { createPageView } from '../render/pageView';
import { PROJECT_DATA_ID } from './html';

function start(project: Project): void {
  const view = createPageView(document.body);
  view.update(project);
  // One screen = the window's height; the width excludes the scrollbar, as in the editor.
  const fit = () => view.setViewport(document.documentElement.clientWidth, window.innerHeight);
  fit();

  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let player: ScrollPlayer = createScrollPlayer(view, project, { reducedMotion: prefersReducedMotion() });

  window.addEventListener('resize', () => {
    fit();
    player.refresh();
  });
  // The visitor can switch "reduce motion" on or off while the page is open.
  motion?.addEventListener?.('change', () => {
    player.destroy();
    player = createScrollPlayer(view, project, { reducedMotion: motion.matches });
  });
}

const data = document.getElementById(PROJECT_DATA_ID);
if (data?.textContent) start(JSON.parse(data.textContent) as Project);
