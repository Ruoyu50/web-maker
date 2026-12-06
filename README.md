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
**Timeline** at the bottom to reorder and shift timing, and press **Preview** (or ▶ Play) to
play the section with the same engine the export will use.

## Test

```sh
pnpm test           # Vitest: schema, engine (scheduler + player in jsdom), editor model/store/storage
pnpm typecheck      # tsc --noEmit in every package
pnpm e2e:install    # once: download Playwright's Chromium + WebKit
pnpm test:e2e       # Playwright editor flows in Chromium and WebKit (starts the dev server)
```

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
