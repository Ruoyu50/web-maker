import type { Player } from '@mg/engine';

interface Props {
  player: Player;
  time: number;
  playing: boolean;
}

/** Play / pause, restart, and a scrubber over the section timeline. */
export function PlaybackBar({ player, time, playing }: Props) {
  const duration = player.duration;
  return (
    <div className="playback" data-testid="playback">
      <button
        className="btn"
        data-testid="play-toggle"
        aria-label={playing ? 'Pause' : 'Play'}
        onClick={() => (playing ? player.pause() : player.play())}
      >
        {playing ? '❚❚' : '▶'}
      </button>
      <button className="btn" aria-label="Restart" onClick={() => player.restart()}>
        ↺
      </button>
      <input
        type="range"
        className="playback__scrub"
        aria-label="Time"
        data-testid="scrubber"
        min={0}
        max={Math.max(duration, 0.01)}
        step={0.01}
        value={Math.min(time, duration)}
        onChange={(e) => player.seek(Number(e.target.value))}
        onPointerDown={() => player.pause()}
      />
      <span className="playback__time" data-testid="playback-time">
        {time.toFixed(2)} / {duration.toFixed(2)} s
      </span>
    </div>
  );
}
