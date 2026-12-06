import type { gsap } from 'gsap';
import { resolveFeel, type Element, type Track, type TrackKind } from '@mg/schema';
import { effectOf } from '../effects/registry';
import { mirrorEase } from '../effects/params';
import type { PlayMode } from '../effects/types';
import { restFor, type MotionKey, type MotionTarget } from '../motion/motionState';
import type { FeelSource } from '../timeline/schedule';

const MODES: Record<TrackKind, PlayMode> = {
  in: 'in',
  out: 'out',
  emphasis: 'once',
  loop: 'loop',
  scroll: 'in',
  interaction: 'once',
};

export interface TrackBuild {
  tl: gsap.core.Timeline;
  at: number;
  duration: number;
  track: Track;
  /** The element that moves (owner, or a child for "each child" stagger). */
  element: Element;
  target: MotionTarget;
  feels: FeelSource;
  split(unit: 'chars' | 'words'): HTMLElement[];
}

/** Add one track's tweens for one target to a timeline. */
export function buildTrack(b: TrackBuild): void {
  const { def, params } = effectOf(b.track, b.element);
  const feel = resolveFeel(b.track.feel, b.feels);
  const mode = MODES[b.track.kind];

  if (def.build) {
    def.build({ tl: b.tl, at: b.at, mode, duration: b.duration, target: b.target, params, feel, element: b.element, split: b.split });
    return;
  }
  if (!def.offState) return;
  const off = def.offState({ params, feel, element: b.element });
  const rest = restFor(Object.keys(off) as MotionKey[]);
  if (mode === 'out') {
    b.tl.fromTo(b.target.state, rest, { ...off, duration: b.duration, ease: mirrorEase(feel.ease), immediateRender: false }, b.at);
  } else {
    // immediateRender: the element sits in its "away" state until its entrance starts.
    b.tl.fromTo(b.target.state, off, { ...rest, duration: b.duration, ease: feel.ease, immediateRender: true }, b.at);
  }
}
