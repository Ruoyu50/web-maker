import { expect, test, type Page } from '@playwright/test';
import { manyFades, openPage, sectionTop } from './fixtures';

/*
 * Performance check for how fades reach the screen. The engine fades with `filter: opacity()`
 * so the element's own `opacity` stays the renderer's; the alternative is plain `opacity`.
 * 40 elements fade at once, (a) playing by themselves and (b) scrubbed by fast scrolling in a
 * pinned section. We record frame intervals with requestAnimationFrame and compare.
 *
 * If filter were noticeably slower the engine would switch fades to an opacity wrapper; the
 * assertion guards that decision. Numbers are attached to the test report (and printed).
 */

/** MG_PERF_COUNT=120 pnpm test:e2e e2e/page/perf.spec.ts for a heavier run. */
const COUNT = Number(process.env.MG_PERF_COUNT ?? 40);
const RUNS = 3;

interface Stats {
  frames: number;
  mean: number;
  p95: number;
  long: number;
}

async function record(page: Page, during: () => Promise<void>): Promise<Stats> {
  await page.evaluate(() => {
    const w = window as any;
    w.__frames = [];
    w.__rec = true;
    const tick = (t: number) => {
      w.__frames.push(t);
      if (w.__rec) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await during();
  const times: number[] = await page.evaluate(() => {
    const w = window as any;
    w.__rec = false;
    return w.__frames;
  });
  const gaps = times.slice(1).map((t, i) => t - times[i]!).sort((a, b) => a - b);
  const mean = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
  return { frames: gaps.length, mean, p95: gaps[Math.floor(gaps.length * 0.95)] ?? 0, long: gaps.filter((g) => g > 34).length };
}

async function autoRun(page: Page, fade: string): Promise<Stats> {
  await openPage(page, manyFades('auto', COUNT), { fadeProperty: fade });
  // The section is at the top, so it starts playing on load: record the 2 s fade.
  return record(page, () => page.waitForTimeout(2000));
}

async function scrollRun(page: Page, fade: string): Promise<Stats> {
  await openPage(page, manyFades('scrollPinned', COUNT), { fadeProperty: fade });
  await page.mouse.move(700, 450);
  const top = await sectionTop(page, 0);
  expect(top).toBe(0);
  return record(page, async () => {
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, 120);
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -120);
    await page.waitForTimeout(300);
  });
}

// The two measurements must not share the CPU with each other either.
test.describe.configure({ mode: 'serial' });

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

for (const [name, run] of [
  ['playing', autoRun],
  ['fast scroll scrubbing', scrollRun],
] as const) {
  test(`perf: ${COUNT} elements fading at once while ${name}: filter vs opacity`, async ({ page }, info) => {
    test.slow();
    const results: Record<string, Stats[]> = { filter: [], opacity: [] };
    for (let r = 0; r < RUNS; r++) {
      for (const fade of ['filter', 'opacity'] as const) results[fade]!.push(await run(page, fade));
    }
    const summary = Object.fromEntries(
      Object.entries(results).map(([k, v]) => [k, { meanMs: +median(v.map((s) => s.mean)).toFixed(2), p95Ms: +median(v.map((s) => s.p95)).toFixed(2), longFrames: median(v.map((s) => s.long)), frames: median(v.map((s) => s.frames)) }]),
    );
    const line = `[${info.project.name}] ${name}: ${JSON.stringify(summary)}`;
    console.log(line);
    info.annotations.push({ type: 'perf', description: line });

    // "Noticeably slower" = more than 25% (+2 ms of timer noise) on mean or p95 frame time.
    expect(summary.filter!.meanMs).toBeLessThanOrEqual(summary.opacity!.meanMs * 1.25 + 2);
    expect(summary.filter!.p95Ms).toBeLessThanOrEqual(summary.opacity!.p95Ms * 1.25 + 2);
  });
}
