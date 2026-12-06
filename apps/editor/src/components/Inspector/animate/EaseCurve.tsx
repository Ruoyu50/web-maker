import { gsap } from '@mg/engine';

const W = 96;
const H = 48;
const PAD = 8;

/** A small plot of an ease (progress over time), with room for overshoot. */
export function EaseCurve({ ease }: { ease: string }) {
  let fn: (t: number) => number;
  try {
    fn = gsap.parseEase(ease) ?? ((t: number) => t);
  } catch {
    fn = (t) => t;
  }
  const y = (v: number) => H - PAD - v * (H - 2 * PAD);
  const points = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    return `${(t * W).toFixed(1)},${y(fn(t)).toFixed(1)}`;
  });
  return (
    <svg className="ease-curve" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label={`Ease curve ${ease}`} data-testid="ease-curve">
      <line x1={0} y1={y(0)} x2={W} y2={y(0)} className="ease-curve__guide" vectorEffect="non-scaling-stroke" />
      <line x1={0} y1={y(1)} x2={W} y2={y(1)} className="ease-curve__guide" vectorEffect="non-scaling-stroke" />
      <polyline points={points.join(' ')} className="ease-curve__line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
