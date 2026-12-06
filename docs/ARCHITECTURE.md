# Architecture

MG Tool is a local web app for building 2D interactive narrative pages (portfolios, explainers,
brand stories, interactive shorts) and exporting them as one self-contained HTML file.

The full product design (in Chinese) is in [`/MG Tool 应用架构设计.md`](../MG%20Tool%20应用架构设计.md).
This document covers the data model and package boundaries.

## Principles

- **Presets by default, full control when needed.** The default UI uses names and dragging;
  advanced panels show exact numbers.
- **Batch first.** Anything you can do to one element works on a multi-selection or a group.
- **One engine.** Editor canvas, editor preview and exported page all render through
  `packages/engine`, so they always match.
- **No animation by default.** New elements have zero tracks; the user adds them.

## Packages

```
packages/schema     Types, zod validation, defaults, tree helpers, migrations. No DOM.
packages/engine     Pure TS, no React. Renders a section into a DOM root; (M2) builds GSAP timelines.
packages/exporter   (M4) Bundles project + engine + GSAP + inlined images into one HTML file.
apps/editor         React + Vite + Zustand editor. Calls the engine directly for canvas and preview.
e2e/                Playwright tests (Chromium + WebKit) for editor flows and, later, exported pages.
```

Dependency direction: `editor → engine → schema`, `exporter → engine → schema`. The engine and
schema never import React or the editor. Workspace packages are consumed as TypeScript source
(`main: src/index.ts`); Vite and Vitest compile them, so there is no build step between packages.

## Data model

All of a project is one JSON document (`packages/schema/src`).

```
Project
├─ version, id, name, createdAt, updatedAt
├─ tokens      { colors[], fonts[] }          referenced as { token: id }
├─ feels       FeelPreset[]                   Light / Heavy / Bouncy / Smooth + user presets
├─ defaultFeelId
├─ assets      Asset[]                        images inline as data URLs
└─ sections    Section[] (ordered, ≥1)
   ├─ name, template (auto | click | scrollPinned | scrollTrigger | horizontal | stepper)
   ├─ templateOptions { scrollLength, showProgress }
   ├─ background { color, imageAssetId, fit }
   ├─ stage { width, height }                 default 1920 × 1080
   ├─ transition { effect, direction, feel }
   └─ elements  Element[]  (flat list)
      ├─ type: rect | ellipse | text | image | group | svg | video
      ├─ name, x, y, width, height, rotation, opacity
      ├─ parentId (group), locked, hidden
      ├─ style (per type), alt (image/svg/video)
      └─ tracks  Track[]
         ├─ kind: in | out | emphasis | loop | scroll | interaction
         ├─ enabled
         ├─ effect   { id, params }
         ├─ feel     { kind: 'preset', presetId } | { kind: 'custom', duration, ease, extra }
         ├─ trigger  section | click | hover | viewport | scroll
         ├─ timing   { mode: afterPrevious | withPrevious | exact | withNextIn, offset }
         ├─ stagger  { target: batch | children, batchId, order, interval, seed } | null
         └─ keyframes[]  (advanced; empty = the effect drives the motion)
```

### Key conventions

- **Geometry is absolute** stage pixels, for every element including group children.
  `x, y` is the top-left of the unrotated box; rotation (degrees) is around the box center.
  The renderer converts children to parent-relative positions when it nests DOM nodes.
- **Z-order is array order** in `section.elements`, compared among siblings (same `parentId`).
  Later = in front. There is no separate z field: one source of truth, no renumbering.
- **Groups are derived.** A group's box is the union of its children's rotated bounds and is
  recomputed after every edit (`normalizeGroups`). Its rotation stays 0 in the editor; rotating
  a group rotates its children around the group center. Empty groups are removed.
- **Feels by reference.** Tracks point at a preset id, so editing a preset updates every use.
- **Out tracks** default to `timing.mode = 'withNextIn'`: leave when the next element enters,
  or at section end if last — turning one on always visibly does something.
- **Stagger.** Tracks created together on a multi-selection share a `batchId`; the engine
  orders them by `order` and spaces them by `interval`. On a group, `target: 'children'` runs
  the track on each child instead of the group box. `seed` keeps "random" stable between
  preview and export.
- **Integrity** (`integrity.ts`) checks what zod shapes can't: unique ids, parent links point at
  groups in the same section, no cycles, and feel/asset/token references exist.

### Versioning

`PROJECT_VERSION` (currently 1) is stored in every project. `migrateProject(raw)` upgrades
older documents step by step through the `migrations` registry (`N → N+1`) and then validates.
Storage and (M4) `.mgproj` import go through it, so old files keep opening.

## Engine (`packages/engine`)

- `createStageRenderer(host, mode)` → `{ stage, update(section, ctx), getNode(id), destroy() }`.
  A keyed DOM renderer: nodes are reused by element id, restyled, and re-ordered; group
  children are nested inside the group's node.
- `mode: 'editor'` keeps hidden elements in the DOM (`display:none`), makes locked ones ignore
  the pointer, and doesn't clip the stage (off-stage elements stay visible for animation
  setup). `mode: 'player'` omits hidden elements and clips.
- M2 adds timeline building (one GSAP master timeline per section) and play/pause/seek/progress;
  M3 adds scroll binding per template.

## Editor (`apps/editor/src`)

```
model/        Pure operations on a Section (geometry, transform, structure, align, clipboard).
              They mutate what they're given; the store passes immer drafts. Unit-tested.
store/        documentStore (project + undo/redo + gestures), uiStore (selection, tool, zoom…),
              actions (commands used by UI and shortcuts), selectors, sync (prune stale selection).
storage/      ProjectStorage interface, Dexie (IndexedDB) and in-memory implementations, autosave.
components/   TopBar, LeftPanel (sections + layer tree), Canvas (engine host + overlay +
              gestures), Inspector (Design / Animate), Timeline, Preview.
hooks/        useShortcuts (Figma-like keyboard map).
lib/          image import/compression, drag helper, file picker.
```

### Undo / redo

`documentStore` keeps immutable project snapshots (`past`, `future`, limit 200). Every change
goes through `commit(recipe)` (immer). Continuous edits — dragging, resizing, rotating,
scrubbing a number, picking a color, typing text — use a **gesture**: `beginGesture()`, any
number of `updateGesture(recipe)` calls (each re-applied to the starting state), then
`endGesture()` pushes exactly one undo step. UI state (selection, zoom, tool) is not undoable.

### Storage

`ProjectStorage` (`list / load / save / remove`) is the only thing the editor knows about
persistence; `createDexieStorage()` implements it on IndexedDB (database `mg-tool`, table
`projects`, raw JSON stored so it can be migrated on load). Autosave writes 400 ms after the
last change and waits for gestures to finish. A cloud backend can implement the same interface.
