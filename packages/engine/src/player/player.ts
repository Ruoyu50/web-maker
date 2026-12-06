import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Section } from '@mg/schema';
import { createMotionTarget, type FadeProperty, type MotionState, type MotionTarget } from '../motion/motionState';
import type { StageRenderer } from '../render/stageRenderer';
import { computeSchedule, type FeelSource, type Schedule, type ScheduleEntry } from '../timeline/schedule';
import { viewportGroups, type ViewportMode } from '../timeline/viewportGroups';
import { buildTrack } from './buildTrack';

gsap.registerPlugin(SplitText);

export interface PlayerOptions {
  /** Called on every frame (and seek) with the section time in seconds. */
  onUpdate?(time: number): void;
  /** The section timeline reached its end (loops keep running). */
  onComplete?(): void;
  /**
   * What waits for the viewport instead of playing on the section timeline (see
   * viewportGroups.ts). Default 'timeline': everything on the timeline, as in the editor preview.
   */
  viewport?: ViewportMode;
  /** prefers-reduced-motion: every entrance / exit is a plain fade; emphasis and loops are off. */
  reducedMotion?: boolean;
  fadeProperty?: FadeProperty;
}

/** Tracks that play once their elements scroll into view; the page runtime calls `play`. */
export interface PlayerGroup {
  readonly id: string;
  readonly elementIds: readonly string[];
  /** Stage px of the group's topmost element, and the viewport line it has to cross ("80%"). */
  readonly top: number;
  readonly viewportLine: string;
  play(): void;
  played(): boolean;
}

export interface Player {
  readonly schedule: Schedule;
  /** Seconds of the section timeline; loops and viewport groups excluded. */
  readonly duration: number;
  /** Click-to-advance stops on the section timeline; the last one is `duration`. */
  readonly steps: readonly number[];
  readonly groups: readonly PlayerGroup[];
  play(): void;
  pause(): void;
  /** Back to 0 and play. */
  restart(): void;
  /** Jump to a time (seconds). Keeps playing if it was mid-playback; otherwise stays paused. */
  seek(seconds: number): void;
  /** Play (forwards or backwards) to a time and stop there: one click-to-advance step. */
  tweenTo(seconds: number): void;
  /**
   * The section is on screen: loops may run even while the timeline is paused or scroll-driven.
   * Off screen they pause.
   */
  setLive(live: boolean): void;
  time(): number;
  isPlaying(): boolean;
  /** Current motion values of an element's node (tests, debugging). */
  motionOf(id: string): Readonly<MotionState> | undefined;
  /** Stop everything and put every node back to rest. */
  destroy(): void;
}

interface Loop {
  start: number;
  tl: gsap.core.Timeline;
  target: MotionTarget;
}

/**
 * Builds one GSAP master timeline for a section from its schedule, on the nodes of a renderer
 * that has already drawn the section. Loops run on their own repeating timelines; click / hover
 * tracks get paused timelines played by DOM events; viewport groups get paused timelines played
 * by the page runtime.
 */
export function createPlayer(renderer: StageRenderer, section: Section, feels: FeelSource, options: PlayerOptions = {}): Player {
  const schedule = computeSchedule(section, feels);
  const split = viewportGroups(section, schedule, options.viewport ?? 'timeline');
  const reduced = options.reducedMotion ?? false;
  const elements = new Map(section.elements.map((e) => [e.id, e]));
  const targets = new Map<string, MotionTarget>();
  const splits = new Map<string, SplitText>();
  const cleanups: (() => void)[] = [];
  let playing = false;
  let live = false;
  let stepTween: gsap.core.Tween | null = null;

  const targetFor = (id: string): MotionTarget | undefined => {
    let t = targets.get(id);
    if (!t) {
      const node = renderer.getNode(id);
      if (!node) return undefined; // e.g. hidden elements aren't rendered in player mode
      t = createMotionTarget(id, node, options.fadeProperty);
      targets.set(id, t);
    }
    return t;
  };
  const writeAll = () => targets.forEach((t) => t.write());

  const splitFor = (target: MotionTarget) => (unit: 'chars' | 'words') => {
    let s = splits.get(target.id);
    if (!s) {
      s = SplitText.create(target.node, { type: 'words,chars' });
      splits.set(target.id, s);
    }
    return (unit === 'chars' ? s.chars : s.words) as HTMLElement[];
  };

  const add = (tl: gsap.core.Timeline, e: ScheduleEntry, at: number): MotionTarget | undefined => {
    const track = elements.get(e.elementId)?.tracks.find((t) => t.id === e.trackId);
    const element = elements.get(e.targetId);
    const target = targetFor(e.targetId);
    if (!track || !element || !target) return undefined;
    buildTrack({ tl, at, duration: e.duration, track, element, target, feels, split: splitFor(target), reduced });
    return target;
  };

  // ---- section timeline ----
  const tick = () => {
    writeAll();
    syncLoops();
    options.onUpdate?.(master.time());
  };
  const master = gsap.timeline({ paused: true, onUpdate: tick, onComplete: () => options.onComplete?.() });
  for (const e of split.timeline) add(master, e, e.start);
  const duration = Math.max(0, ...split.timeline.map((e) => e.start + e.duration));
  // Keep the timeline as long as the schedule even if the tail is empty.
  if (master.duration() < duration) master.set({}, {}, duration);
  const steps = duration > 0 ? [...schedule.steps.filter((t) => t < duration - 0.0005), duration] : [];

  // ---- loops ----
  const makeLoop = (e: ScheduleEntry): Loop | null => {
    if (reduced) return null;
    const tl = gsap.timeline({ paused: true, repeat: -1 });
    const target = add(tl, e, 0);
    if (!target || tl.duration() === 0) {
      tl.kill();
      return null;
    }
    tl.eventCallback('onUpdate', () => target.write());
    return { start: e.start, tl, target };
  };
  const restLoop = (loop: Loop) => {
    loop.target.state.lpScale = 1;
    loop.target.state.lpY = 0;
    loop.target.write();
  };
  const loops = split.loops.map(makeLoop).filter((l) => l !== null);

  /** Timeline loops follow the section time: reset before their start, running after it. */
  function syncLoops() {
    const t = master.time();
    for (const loop of loops) {
      if (t < loop.start) {
        if (loop.tl.totalTime() !== 0 || !loop.tl.paused()) {
          loop.tl.pause().totalTime(0);
          restLoop(loop);
        }
      } else if ((playing || live) && loop.tl.paused()) {
        loop.tl.totalTime(t - loop.start).play();
      }
    }
  }

  // ---- viewport groups ----
  const groupLoops: (Loop & { started: boolean })[] = [];
  const delayed: gsap.core.Tween[] = [];
  const groupTimelines: gsap.core.Timeline[] = [];
  const groups: PlayerGroup[] = split.groups.map((g) => {
    const tl = gsap.timeline({ paused: true, onUpdate: writeAll });
    groupTimelines.push(tl);
    for (const e of g.entries) add(tl, e, e.start);
    const mine = g.loops.map(makeLoop).filter((l) => l !== null).map((l) => ({ ...l, started: false }));
    groupLoops.push(...mine);
    let played = false;
    return {
      id: g.id,
      elementIds: g.elementIds,
      top: g.top,
      viewportLine: g.viewportLine,
      played: () => played,
      play() {
        if (played) return;
        played = true;
        tl.play();
        for (const loop of mine) {
          delayed.push(
            gsap.delayedCall(loop.start, () => {
              loop.started = true;
              if (live) loop.tl.play();
            }),
          );
        }
      },
    };
  });

  // ---- click / hover ----
  for (const e of schedule.triggered) {
    const track = elements.get(e.elementId)?.tracks.find((t) => t.id === e.trackId);
    if (!track || (track.trigger.type !== 'click' && track.trigger.type !== 'hover')) continue;
    const tl = gsap.timeline({ paused: true, onUpdate: writeAll });
    if (!add(tl, e, 0)) continue;
    const node = renderer.getNode(track.trigger.targetId ?? e.elementId);
    if (!node) continue;
    const listen = (type: string, fn: (ev: Event) => void) => {
      node.addEventListener(type, fn);
      cleanups.push(() => node.removeEventListener(type, fn));
    };
    if (track.trigger.type === 'hover') {
      listen('mouseenter', () => void tl.play());
      listen('mouseleave', () => void tl.reverse());
    } else {
      listen('click', (ev) => {
        // The element's own interaction; not a click-to-advance on the section.
        ev.stopPropagation();
        tl.restart();
      });
      node.style.cursor = 'pointer';
    }
    cleanups.push(() => tl.kill());
  }

  writeAll();

  const clamp = (t: number) => Math.min(Math.max(0, t), duration);
  const stopStep = () => {
    stepTween?.kill();
    stepTween = null;
  };

  const player: Player = {
    schedule,
    duration,
    steps,
    groups,
    play() {
      stopStep();
      if (master.progress() >= 1) master.time(0);
      playing = true;
      master.play();
      syncLoops();
    },
    pause() {
      stopStep();
      playing = false;
      master.pause();
      loops.forEach((l) => l.tl.pause());
    },
    restart() {
      player.seek(0);
      player.play();
    },
    seek(seconds) {
      // Only an in-progress playback carries on; after the end, seeking leaves it paused there.
      playing = playing && master.progress() < 1;
      stopStep();
      const t = clamp(seconds);
      if (!playing) master.pause();
      master.time(t, false);
      for (const loop of loops) {
        loop.tl.pause().totalTime(Math.max(0, t - loop.start));
        if (t < loop.start) Object.assign(loop.target.state, { lpScale: 1, lpY: 0 });
        loop.target.write();
      }
      writeAll();
      if (playing) master.play();
      if (playing || live) syncLoops();
      options.onUpdate?.(t);
    },
    tweenTo(seconds) {
      stopStep();
      playing = false;
      master.pause();
      stepTween = master.tweenTo(clamp(seconds), { onUpdate: tick, onComplete: stopStep });
    },
    setLive(on) {
      live = on;
      if (on) {
        syncLoops();
        groupLoops.forEach((l) => l.started && l.tl.play());
      } else {
        loops.forEach((l) => l.tl.pause());
        groupLoops.forEach((l) => l.tl.pause());
      }
    },
    time: () => master.time(),
    isPlaying: () => (playing && master.progress() < 1) || stepTween !== null,
    motionOf: (id) => targets.get(id)?.state,
    destroy() {
      playing = false;
      stopStep();
      master.kill();
      loops.forEach((l) => l.tl.kill());
      groupLoops.forEach((l) => l.tl.kill());
      groupTimelines.forEach((tl) => tl.kill());
      delayed.forEach((d) => d.kill());
      cleanups.forEach((fn) => fn());
      splits.forEach((s) => s.revert());
      targets.forEach((t) => t.reset());
      splits.clear();
      targets.clear();
    },
  };
  return player;
}
