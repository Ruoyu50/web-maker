export {
  createPageView,
  ELEMENT_ID_ATTR,
  SECTION_ID_ATTR,
  type PageView,
  type RenderOptions,
} from './render/pageView';
export { computeLayout, injectPageCss, PAGE_CSS, type PageLayout } from './render/layout';
export { applyBox, applyVisual, type StyleContext } from './render/styles';
export {
  applyMotion,
  baseColor,
  composeVisual,
  mixColor,
  REST,
  RISE_DISTANCE,
  type MotionState,
  type Visual,
} from './motion/compose';
export {
  APPEAR_LINE,
  createScrollPlayer,
  prefersReducedMotion,
  STAGGER,
  type ScrollPlayer,
  type ScrollPlayerOptions,
} from './player/scrollPlayer';
