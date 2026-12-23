import {
  createEllipse,
  createId,
  createProject,
  createRect,
  createSection,
  createText,
  defaultFeel,
  type Element,
  type Project,
  type Section,
} from '@mg/schema';

/*
 * "Three Orange Balls": the validation page, built from the same data model the editor writes.
 * Six screens:
 *   Hero     1 screen   the title rises in, line by line; a ball pops in.
 *   Gather   pinned 2   three balls gather while the section stays put; halfway the caption
 *                       swaps (one fades out, the other fades in). Reverses on scroll up.
 *   Bubbles  1 screen   six bubble cards pop in, staggered, row by row.
 *   Outro    1 screen   two balls drift at different speeds (parallax).
 *
 * Ids and timestamps are fixed so samples/three-orange-balls.html is reproducible
 * (`pnpm sample:export`). "Open sample" asks for a fresh project id.
 */

const PAPER = '#F4F1EA';
const INK = '#111111';
const ORANGE = '#FF5A1F';
const STONE = '#D9D4C7';

const CREATED = Date.UTC(2026, 11, 1);

function id<T extends Element | Section>(value: T, fixed: string): T {
  value.id = fixed;
  return value;
}

/** Text whose color differs from the default ink, with the measured height filled in. */
function text(fixed: string, init: Parameters<typeof createText>[0] & { color?: string; align?: 'left' | 'center' | 'right' }): Element {
  const el = id(createText(init), fixed);
  if (el.type === 'text') {
    if (init.color) el.style.color = init.color;
    if (init.align) el.style.align = init.align;
  }
  return el;
}

function hero(): Section {
  const s = id(createSection('Hero', { background: PAPER }), 'sec_hero');
  const kicker = text('el_kicker', { name: 'Kicker', text: 'A scroll story in four parts', role: 'body', x: 120, y: 200, width: 800, height: 36 });
  const title = text('el_title', { name: 'Title', text: 'Three Orange Balls', role: 'h1', x: 120, y: 260, width: 1000, height: 256 });
  const sub = text('el_sub', { name: 'Subtitle', text: 'Scroll to watch them find each other.', role: 'body', x: 120, y: 560, width: 800, height: 36 });
  for (const el of [kicker, title, sub]) el.appear = { type: 'rise', stagger: true, fadeOut: null };
  const ball = id(createEllipse({ name: 'Hero ball', x: 1080, y: 330, width: 220, height: 220, fill: ORANGE }), 'el_hero_ball');
  ball.appear = { type: 'pop', stagger: false, fadeOut: null };
  ball.feel = defaultFeel('bouncy');
  s.elements.push(kicker, title, sub, ball);
  return s;
}

function gather(): Section {
  const s = id(createSection('Gather', { background: INK, pin: 2 }), 'sec_gather');
  const label = text('el_gather_label', { name: 'Label', text: '02 — Gather', role: 'body', x: 120, y: 100, width: 400, height: 36, color: STONE });
  label.appear = { type: 'fade', stagger: false, fadeOut: null };

  // End poses side by side in the middle; each starts somewhere else and arrives in turn.
  const starts = [
    { x: 410, dx: -330, dy: -150, scale: 0.6, color: null, from: 0, to: 1.6, feel: 'smooth' as const },
    { x: 620, dx: 0, dy: 330, scale: 1.5, color: null, from: 0.1, to: 1.7, feel: 'heavy' as const },
    { x: 830, dx: 330, dy: -160, scale: 0.8, color: STONE, from: 0.2, to: 1.8, feel: 'smooth' as const },
  ];
  const balls = starts.map((b, i) => {
    const ball = id(createEllipse({ name: `Ball ${i + 1}`, x: b.x, y: 280, width: 200, height: 200, fill: ORANGE }), `el_ball_${i + 1}`);
    ball.enter = { pose: { dx: b.dx, dy: b.dy, scale: b.scale, rotate: 0, opacity: 1, color: b.color }, from: b.from, to: b.to, clearWindow: true };
    ball.feel = defaultFeel(b.feel);
    return ball;
  });

  // The caption swap, halfway through the pinned stretch (1 screen in).
  const box = { role: 'h2' as const, x: 220, y: 620, width: 1000, height: 62, color: PAPER, align: 'center' as const };
  const alone = text('el_caption_alone', { ...box, name: 'Caption: alone', text: 'Three on their own.' });
  alone.appear = { type: 'none', stagger: false, fadeOut: 1 };
  const together = text('el_caption_together', { ...box, name: 'Caption: together', text: 'Better together.' });
  together.enter = { pose: { dx: 0, dy: 40, scale: 1, rotate: 0, opacity: 0, color: null }, from: 1, to: 1.4, clearWindow: true };

  s.elements.push(label, ...balls, alone, together);
  return s;
}

function bubbles(): Section {
  const s = id(createSection('Bubbles', { background: STONE }), 'sec_bubbles');
  const title = text('el_bubbles_title', { name: 'Title', text: 'Six little bubbles', role: 'h2', x: 120, y: 90, width: 900, height: 62 });
  title.appear = { type: 'rise', stagger: false, fadeOut: null };
  s.elements.push(title);
  const fills = [ORANGE, INK, PAPER, PAPER, ORANGE, INK];
  for (let i = 0; i < 6; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const card = id(
      createRect({ name: `Bubble ${i + 1}`, x: 120 + col * 420, y: 240 + row * 300, width: 360, height: 240, radius: 120, fill: fills[i] }),
      `el_bubble_${i + 1}`,
    );
    card.appear = { type: 'pop', stagger: true, fadeOut: null };
    card.feel = defaultFeel('bouncy');
    s.elements.push(card);
  }
  return s;
}

function outro(): Section {
  const s = id(createSection('Outro', { background: ORANGE }), 'sec_outro');
  // Both balls are centered on the middle line, so they land on their designed spots at the end.
  const far = id(createEllipse({ name: 'Far ball', x: 860, y: 170, width: 560, height: 560, fill: INK }), 'el_far_ball');
  far.speed = 0.6;
  const near = id(createEllipse({ name: 'Near ball', x: 760, y: 380, width: 140, height: 140, fill: PAPER }), 'el_near_ball');
  near.speed = 1.5;
  const bye = text('el_bye', { name: 'Bye', text: 'That’s all.', role: 'h1', x: 120, y: 300, width: 700, height: 128 });
  bye.appear = { type: 'rise', stagger: true, fadeOut: null };
  const made = text('el_made', { name: 'Made with', text: 'Made with Web Maker. Scroll back up to play it in reverse.', role: 'body', x: 120, y: 470, width: 640, height: 36 });
  made.appear = { type: 'rise', stagger: true, fadeOut: null };
  s.elements.push(far, near, bye, made);
  return s;
}

/** The sample page. `fresh` gives it a new project id and timestamps (for "Open sample"). */
export function createSampleProject(fresh = false): Project {
  const p = createProject('Three Orange Balls');
  p.id = fresh ? createId('prj') : 'prj_three_orange_balls';
  p.createdAt = p.updatedAt = fresh ? Date.now() : CREATED;
  p.sections = [hero(), gather(), bubbles(), outro()];
  return p;
}
