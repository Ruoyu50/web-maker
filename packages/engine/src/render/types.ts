import type { Asset, Tokens } from '@mg/schema';

/**
 * editor: hidden elements stay in the DOM (display:none), locked ones ignore the pointer,
 *         stage does not clip so off-stage elements stay visible.
 * player: hidden elements are not rendered; the stage clips.
 */
export type RenderMode = 'editor' | 'player';

export interface RenderContext {
  tokens: Tokens;
  assets: readonly Asset[];
  /** Rendered but visually suppressed (e.g. text being edited in an overlay). */
  invisibleIds?: ReadonlySet<string>;
}
