# MG Tool

A local web app for designing 2D interactive narrative pages and exporting them as a single
self-contained HTML file. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/CHANGELOG.md](docs/CHANGELOG.md).

## Requirements

- Node 22+
- pnpm 9 (`corepack enable` gives you the version pinned in `package.json`)

## Run

```sh
pnpm install
pnpm dev            # editor at http://localhost:5173
```

Projects autosave to the browser's IndexedDB; the last edited project opens on launch.

Animate: select elements → **Animate** tab → **+ In / Out / Emphasis / Loop**. Open the
**Timeline** at the bottom to reorder and shift timing (Alt-drag a bar to move only that one);
**▶ Play** plays the section's timeline with a scrubber.

Playback: with nothing selected, the Design tab sets the section's template: **Auto play**,
**Click to advance**, **Scroll story (pinned)** or **Scroll trigger**. One page can mix them.
**Preview** opens the whole page as a visitor sees it (scroll, click, ← →), played by the same
engine the export will use. With the OS "reduce motion" setting on, every animation is a fade.

## Test

```sh
pnpm test           # Vitest: schema, engine (scheduler + player in jsdom), editor model/store/storage
pnpm typecheck      # tsc --noEmit in every package
pnpm e2e:install    # once: download Playwright's Chromium + WebKit
pnpm test:e2e       # Playwright in Chromium and WebKit (starts the dev server): editor flows,
                    # playback templates on play.html, then the fade performance check on its own
```

`MG_PERF_COUNT=150 pnpm test:e2e e2e/page/perf.spec.ts` runs the performance check with more
elements; the frame times are printed and attached to the report.

## Export

Single-file HTML export and `.mgproj` import/export arrive in M4.

## Layout

```
packages/schema   data model, validation, migrations
packages/engine   DOM renderer, effects, scheduler and GSAP player; shared by editor and export
apps/editor       React editor
e2e/              Playwright tests
docs/             architecture and changelog
```
