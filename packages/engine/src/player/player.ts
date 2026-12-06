import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Section } from '@mg/schema';
import { createMotionTarget, type MotionState, type MotionTarget } from '../motion/motionState';
import type { StageRenderer } from '../render/stageRenderer';
import { computeSchedule, type FeelSource, type Schedule, type ScheduleEntry } from '../timeline/schedule';
import { buildTrack } from './buildTrack';

gsap.registerPlugin(SplitText);

export interface PlayerOptions {
  /** Called on every frame (and seek) with the section time in seconds. */
  onUpdate?(time: number): void;
  /** The section timeline reached its end (loops keep running). */
  onComplete?(): void;
}

export interface Player {
  readonly schedule: Schedule;
  /** Seconds; loops excluded. */
  readonly duration: number;
  play(): void;
  pause(): void;
  /** Back to 0 and play. */
  restart(): void;
  /** Jump to a time (seconds). Keeps playing if it was mid-playback; otherwise stays paused. */
  seek(seconds: number): void;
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
 * tracks get paused timelines played by DOM events.
 */
export function createPlayer(renderer: StageRenderer, section: Section, feels: FeelSource, options: PlayerOptions = {}): Player {
  const schedule = computeSchedule(section, feels);
  const elements = new Map(section.elements.map((e) => [e.id, e]));
  const targets = new Map<string, MotionTarget>();
  const splits = new Map<string, SplitText>();
  const cleanups: (() => void)[] = [];
  let playing = false;

  const targetFor = (id: string): MotionTarget | undefined => {
    let t = targets.get(id);
    if (!t) {
      const node = renderer.getNode(id);
      if (!node) return undefined; // e.g. hidden elements aren't rendered in player mode
      t = createMotionTarget(id, node);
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
    buildTrack({ tl, at, duration: e.duration, track, element, target, feels, split: splitFor(target) });
    return target;
  };

  // ---- section timeline ----
  const master = gsap.timeline({
    paused: true,
    onUpdate: () => {
      writeAll();
      syncLoops();
      options.onUpdate?.(master.time());
    },
    onComplete: () => options.onComplete?.(),
  });
  for (const e of schedule.entries) add(master, e, e.start);
  // Keep the timeline as long as the schedule even if the tail is empty.
  if (master.duration() < schedule.duration) master.set({}, {}, schedule.duration);

  // ---- loops ----
  const loops: Loop[] = [];
  for (const e of schedule.loops) {
    const tl = gsap.timeline({ paused: true, repeat: -1 });
    const target = add(tl, e, 0);
    if (!target) continue;
    tl.eventCallback('onUpdate', () => target.write());
    loops.push({ start: e.start, tl, target });
  }

  function syncLoops() {
    const t = master.time();
    for (const loop of loops) {
      if (t < loop.start) {
        if (loop.tl.totalTime() !== 0 || !loop.tl.paused()) {
          loop.tl.pause().totalTime(0);
          loop.target.state.lpScale = 1;
          loop.target.state.lpY = 0;
          loop.target.write();
        }
      } else if (playing && loop.tl.paused()) {
        loop.tl.totalTime(t - loop.start).play();
      }
    }
  }

  // ---- click / hover ----
  for (const e of schedule.triggered) {
    const track = elements.get(e.elementId)?.tracks.find((t) => t.id === e.trackId);
    if (!track || (track.trigger.type !== 'click' && track.trigger.type !== 'hover')) continue;
    const tl = gsap.timeline({ paused: true, onUpdate: writeAll });
    if (!add(tl, e, 0)) continue;
    const node = renderer.getNode(track.trigger.targetId ?? e.elementId);
    if (!node) continue;
    const listen = (type: string, fn: () => void) => {
      node.addEventListener(type, fn);
      cleanups.push(() => node.removeEventListener(type, fn));
    };
    if (track.trigger.type === 'hover') {
      listen('mouseenter', () => void tl.play());
      listen('mouseleave', () => void tl.reverse());
    } else {
      listen('click', () => void tl.restart());
      node.style.cursor = 'pointer';
    }
    cleanups.push(() => tl.kill());
  }

  writeAll();

  const player: Player = {
    schedule,
    duration: schedule.duration,
    play() {
      if (master.progress() >= 1) master.time(0);
      playing = true;
      master.play();
      syncLoops();
    },
    pause() {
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
      playing = player.isPlaying();
      const t = Math.min(Math.max(0, seconds), schedule.duration);
      if (!playing) master.pause();
      master.time(t, false);
      for (const loop of loops) {
        loop.tl.pause().totalTime(Math.max(0, t - loop.start));
        if (t < loop.start) Object.assign(loop.target.state, { lpScale: 1, lpY: 0 });
        loop.target.write();
      }
      writeAll();
      if (playing) {
        master.play();
        syncLoops();
      }
      options.onUpdate?.(t);
    },
    time: () => master.time(),
    isPlaying: () => playing && master.progress() < 1,
    motionOf: (id) => targets.get(id)?.state,
    destroy() {
      playing = false;
      master.kill();
      loops.forEach((l) => l.tl.kill());
      cleanups.forEach((fn) => fn());
      splits.forEach((s) => s.revert());
      targets.forEach((t) => t.reset());
      splits.clear();
      targets.clear();
    },
  };
  return player;
}
