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
packages/engine     Pure TS, no React. Renders a section into a DOM root and plays it (GSAP + SplitText).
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
   ├─ sequence  string[]                      timeline order of animated elements (element ids)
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
- **Stagger and batches.** Tracks created together on a multi-selection are separate per-element
  tracks that share a `batchId`. The engine plays a batch as one timeline item, orders members by
  `order` and spaces them by `interval`. The editor edits a batch as a unit ("Edit as batch"), or
  one member alone ("Edit this one"), which detaches that member (`stagger = null`). On a group,
  `target: 'children'` runs the track on each child instead of the group box. `seed` keeps
  "random" stable between preview and export.
- **Timeline order is `section.sequence`**, not z-order, because draw order and appearance order
  are different things. It's a hint, not an index: animated elements missing from it follow in
  document order, and unknown ids are ignored, so element edits never have to maintain it.
- **Integrity** (`integrity.ts`) checks what zod shapes can't: unique ids, parent links point at
  groups in the same section, no cycles, and feel/asset/token references exist.

### Versioning

`PROJECT_VERSION` (currently 2) is stored in every project. `migrateProject(raw)` upgrades
older documents step by step through the `migrations` registry (`N → N+1`) and then validates.
Storage and (M4) `.mgproj` import go through it, so old files keep opening.
`1 → 2` (M2) adds `section.sequence = []`.

## Engine (`packages/engine`)

- `createStageRenderer(host, mode)` → `{ stage, update(section, ctx), getNode(id), destroy() }`.
  A keyed DOM renderer: nodes are reused by element id, restyled, and re-ordered; group
  children are nested inside the group's node.
- `mode: 'editor'` keeps hidden elements in the DOM (`display:none`), makes locked ones ignore
  the pointer, and doesn't clip the stage (off-stage elements stay visible for animation
  setup). `mode: 'player'` omits hidden elements and clips.

```
render/     createStageRenderer: section → DOM (geometry, styles, z-order)
motion/     MotionState per node + writeMotion: the only CSS animation touches
effects/    effect registry: in/out (offState), text (SplitText), emphasis, loops; param metadata
timeline/   computeSchedule: tracks → start times and click steps (pure; also drives the editor
            timeline); viewportGroups: what waits for the viewport
player/     createPlayer: schedule → GSAP master timeline + loops + click/hover + viewport groups
page/       createPage: the whole project as a scrolling page; playback templates (ScrollTrigger)
```

**Rendering and motion are separate.** The renderer owns `left/top/width/height`,
`transform: rotate()` and `opacity`. Animation owns `translate`, `scale`, `filter` (blur +
`opacity()`) and `clip-path`. GSAP tweens plain `MotionState` objects, and the player writes
them to those CSS properties. So:
- a re-render never cancels an animation, and an animation never loses the element's rotation or
  opacity;
- translate is in the stage frame, so a "slide from left" on a rotated element still moves
  left;
- in/out, emphasis (`emScale`) and loop (`lpScale`, `lpY`) channels combine instead of
  overwriting each other;
- tests can read motion values directly (`player.motionOf(id)`).

**Effects are data plus a small builder.** An in/out effect defines only its "away" state. The
player tweens away → rest for in, and rest → away with a mirrored ease for out, so out is always
the exact reverse. Effects describe their params (`ParamDef`: type, default, range, unit, basic
or advanced, `showIf`), and the editor's Animate tab draws controls from that metadata.

**Scheduling is separate from GSAP.** `computeSchedule(section, feels)` returns entries
`{ trackId, elementId, targetId, kind, start, duration }`, loops, click/hover tracks, per-element
spans (in / hold / out) and the section duration. The rules are documented at the top of
`timeline/schedule.ts`. The player turns entries into tweens, and the editor's timeline draws
bars from the same data, so the two can't disagree.

**Player.** One paused master timeline per section: `play / pause / restart / seek / time /
isPlaying / destroy`. Elements with an in-track are in their away state at time 0 (GSAP
`immediateRender`), so seeking anywhere, including backwards, gives the same frame. Loops have
their own repeating timelines, started and stopped from the master's position, and kept running
while the section is on screen (`setLive`). `tweenTo` plays to a click step. Options choose what
waits for the viewport (`viewport: timeline | viewport | all`), reduced motion (entrances and
exits become fades with the same timing; emphasis and loops stay still) and the fade property.

**Page runtime.** `createPage(body, project)` stacks every section and binds its player to its
template:

| Template | Drives the player with |
|---|---|
| auto | `play()` once, when the section's top crosses 75% of the viewport |
| click | `tweenTo(steps[i])`: click or → for the next step, ← for the previous one |
| scrollPinned | a ScrollTrigger pin for `scrollLength` screens; scroll progress → `seek` |
| scrollTrigger | no timeline; each viewport group `play()`s once its top crosses 80% |

Starting a section and its viewport groups is a position check run once per frame while
scrolling, so jumps and fast scrolls can't skip a trigger. ScrollTrigger is used only for
pinning and scroll progress. The editor's page preview (`play.html` in an iframe) and the
M4 export run this same code, with no React or editor code on the page.

## Editor (`apps/editor/src`)

```
model/        Pure operations on a Section (geometry, transform, structure, align, clipboard,
              tracks). They mutate what they're given; the store passes immer drafts. Unit-tested.
store/        documentStore (project + undo/redo + gestures), uiStore (selection, tool, zoom,
              batch edit mode…), actions + trackActions (commands used by UI and shortcuts),
              selectors, sync (prune stale selection).
storage/      ProjectStorage interface, Dexie (IndexedDB) and in-memory implementations, autosave.
components/   TopBar, LeftPanel (sections + layer tree), Canvas (engine host + overlay + motion
              markers + gestures), Inspector (Design / Animate), Timeline, Preview (engine player).
hooks/        useShortcuts (Figma-like keyboard map).
lib/          image import/compression, drag helper, file picker.
```

### Undo / redo

`documentStore` keeps immutable project snapshots (`past`, `future`, limit 200). Every change
goes through `commit(recipe)` (immer). Continuous edits — dragging, resizing, rotating,
scrubbing a number, picking a color, typing text — use a **gesture**: `beginGesture()`, any
number of `updateGesture(recipe)` calls (each re-applied to the starting state), then
`endGesture()` pushes exactly one undo step. UI state (selection, zoom, tool) is not undoable.

### Animation editing

The Animate tab shows **cards**: one per track, or one per batch (`model/tracks.ts →
trackCards`). Every card edit goes through `editCard`, which resolves the tracks to change with
`cardTarget`: the whole batch, or one member plus "detach" when the batch is in "Edit this one"
mode (`uiStore.batchSingle`). Canvas markers and timeline drags use the same rule
(`trackTarget`), so all three surfaces behave the same. The canvas never plays animation; Preview
and the effect-tile hover previews create real `createPlayer` instances. Dragging a timeline bar
moves everything chained after it; Alt-drag offsets the next element (`chainedAfter`) so only
that bar moves.

### Preview

Two modes. **Page** loads `play.html` (a second Vite entry: engine only) in an iframe and sends
the project by postMessage, so templates use a real window scroll exactly like the export.
**This section** plays the current section's timeline in place with a scrubber.

### Storage

`ProjectStorage` (`list / load / save / remove`) is the only thing the editor knows about
persistence; `createDexieStorage()` implements it on IndexedDB (database `mg-tool`, table
`projects`, raw JSON stored so it can be migrated on load). Autosave writes 400 ms after the
last change and waits for gestures to finish. A cloud backend can implement the same interface.
