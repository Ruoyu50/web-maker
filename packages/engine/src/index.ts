export { createStageRenderer, ELEMENT_ID_ATTR, type StageRenderer } from './render/stageRenderer';
export type { RenderContext, RenderMode } from './render/types';

export { createPlayer, type Player, type PlayerGroup, type PlayerOptions } from './player/player';
export { createPage, type Page, type PageOptions, type PageSection } from './page/page';
export { pageTemplate, stageScale, viewportFraction, type PageTemplate } from './page/layout';
export { viewportGroups, DEFAULT_VIEWPORT_START, type ViewportGroup, type ViewportMode } from './timeline/viewportGroups';
export {
  computeSchedule,
  sequenceOrder,
  trackDuration,
  DEFAULT_HOLD,
  type Schedule,
  type ScheduleEntry,
  type ElementSpan,
  type Span,
  type FeelSource,
} from './timeline/schedule';
export { staggerOrder, seededRandom } from './timeline/staggerOrder';

export { EFFECTS, getEffect, effectsFor, effectOf } from './effects/registry';
export { slideOffset, SLIDE_DIRECTIONS } from './effects/inOut';
export { countTextUnits } from './effects/text';
export { mirrorEase, resolveParams } from './effects/params';
export type { EffectDef, ParamDef, Params } from './effects/types';
export { motionCss, REST, type FadeProperty, type MotionState } from './motion/motionState';

export { gsap } from 'gsap';
