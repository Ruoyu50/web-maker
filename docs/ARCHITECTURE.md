# Architecture

Web Maker builds one kind of thing: a simple, visually strong **scroll-driven web page**, and
exports it as a single self-contained HTML file. Its defining feature is that one key (Tab)
toggles between Edit and Preview on the same canvas, keeping the scroll position.

The earlier general-purpose design (slides, tracks, timeline) is in
[`/MG Tool 应用架构设计.md`](../MG%20Tool%20应用架构设计.md) and in git history (M1–M3); it no longer
describes the code.

## Principles

- **The canvas is the page.** There is no separate stage or preview window. Edit and Preview
  render the same DOM through the same engine; Edit only adds an overlay.
- **Few concepts.** Sections, elements and three behaviors: pin (sections), appear and move
  while scrolling (elements), plus a parallax speed. Presets first; numbers behind an
  "Advanced" disclosure.
- **One engine.** The editor canvas and the exported page both render through
  `packages/engine`, so they always match.

## Packages

```
packages/schema     Types, zod validation, defaults, migrations. No DOM.
packages/engine     Pure TS, no React. Renders a project as a scrolling page and plays its
                    scroll behaviors with GSAP ScrollTrigger.
apps/editor         React + Vite + Zustand editor.
e2e/                Playwright tests (Chromium + WebKit).
```

Dependency direction: `editor → engine → schema`. The engine and schema never import React or
the editor. Workspace packages are consumed as TypeScript source.

## Data model (`packages/schema/src`, version 3)

```
Project
├─ version, id, name, createdAt, updatedAt
├─ palette   string[]                         swatches offered by every color field
├─ type      { family, h1, h2, body }         each role: size, weight, lineHeight, letterSpacing
├─ assets    Asset[]                          images inline as data URLs
└─ sections  Section[]                        top to bottom, ≥ 1
   ├─ name, height (screens), pin (screens, 0 = not pinned), background
   └─ elements Element[]                      back to front
      ├─ type: rect | ellipse | text | image
      ├─ name, x, y, width, height, rotation, opacity      ← the normal (= end) pose
      ├─ style: rect {fill, radius} · ellipse {fill} · text {text, role, color, align}
      │         image {assetId, fit, radius} (+ alt)
      ├─ appear  { type: none|fade|rise|pop|scale, stagger, fadeOut: screens | null }
      ├─ move    { start: {dx, dy, scale, rotate, opacity, color|null}, from, to } | null
      ├─ speed   parallax, 1 = with the page
      └─ feel    { preset: smooth|snappy|bouncy|heavy|custom, duration, ease }
```

- **Design frame.** One screen is 1440 × 900 design pixels (`PAGE_WIDTH`, `SCREEN_HEIGHT`).
  A section `height` of 2 gives a stage of 1440 × 1800. Element geometry is relative to its
  section's stage.
- **Pinned sections.** With `pin > 0` the stage is one screen (`stageScreens`), and the
  section takes 1 + pin screens of the page (`sectionScreens`). `pageMap(sections)` gives each
  section's start in screens and the total page length.
- **Scroll is the timeline.** A move's `from` / `to` are scroll positions in screens relative
  to its section: 0 is when the section's top reaches the top of the window. In a pinned
  section, 0 … pin is the stretch during which it stays put.
- **Text height is derived.** The renderer lets text boxes grow with their content; the editor
  copies the measured height into the model (`documentStore.amend`, no undo step) so selection
  and snapping use the real box.
- **Z-order is array order**; there is no z field.
- **Fade out after.** `appear.fadeOut` uses the same measure: past that point the element fades
  out, above it it fades back in.
- **Versioning.** `migrateProject(raw)` upgrades stored documents through the `migrations`
  registry and validates them. Storage goes through it.
- **Zod-free parts.** `page.ts` (page geometry) and `motion.ts` (appear types, feels, eases)
  don't import zod, and the package is `"sideEffects": false`. The exported page's runtime
  uses only these, so the validation code stays out of the export.

## Engine (`packages/engine`)

`createPageView(host)` → `{ root, layout, update(project), setViewport(w, h), sectionNode(id),
stageNode(id), elementNode(id), destroy() }`.

```
.mg-page                         --mg-vh (one screen, CSS px), --mg-s (design → CSS scale)
└─ section.mg-section            height: sectionScreens × --mg-vh; background; full width
   └─ .mg-frame                  the visible box: stageScreens × --mg-vh
                                 (.mg-frame--pinned: position sticky, top 0)
      └─ .mg-stage               1440 × stageHeight design px, scaled by --mg-s, centered
         └─ .mg-el               one node per element, reused by id
```

**Pinning** is plain CSS: the tall section scrolls past while its one-screen frame sticks to
the top of the window. No JavaScript is involved, so Edit and Preview lay out the same.

**Behaviors.** `createScrollPlayer(view, project, { scroller, reducedMotion })`
(`player/scrollPlayer.ts`) runs in Preview and, from S3, in the exported page.
- **One transform per element.** Each animated element has three numbers: move progress,
  appear progress and parallax offset. `composeVisual` (`motion/compose.ts`) turns them into a
  single `transform`, opacity and color, so behaviors never overwrite each other.
- **Move:** a 0→1 GSAP tween scrubbed by ScrollTrigger over the move's range, with the feel's
  ease; the scrub trails the scroll by half the feel's duration.
- **Parallax:** a ScrollTrigger `onUpdate` that offsets the element by (speed − 1) × its distance
  from the middle of the window.
- **Fade out after:** a ScrollTrigger at `fadeOut` tweens a fourth number, `out`, 0 → 1 on
  enter and back on leave-back (time-based, the feel's duration).
- Scrubbed moves never overshoot: `scrubEase` swaps back/elastic eases for `power2.out`.
- **Appear:** ScrollTrigger `onEnter` plays a 0→1 tween with the feel's duration and ease;
  `onLeaveBack` resets it. Staggered elements of a section use `ScrollTrigger.batch` and play
  0.12 s apart.
- **Positions** are numbers computed from `pageMap` × viewport height, not measured from the
  DOM, so sticky frames and transformed nodes can't skew them.
- **`destroy()`** kills everything and re-applies the static styles.
- **Reduced motion:** appears become fades; moves keep only opacity and color; parallax is off.

**Layout.** `computeLayout(viewportW, viewportH)`: one screen equals one viewport height, and
the scale fits one design screen into the viewport ("contain"). Every vertical distance on the
page is a whole multiple of the viewport height, so a scroll position expressed in screens
means the same thing at any window size. That is what lets Edit and Preview, whose canvases
differ in size, keep the scroll position.

The page CSS (`PAGE_CSS`) is injected once per document; the export ships it inline.

**Ghosts.** `RenderOptions.ghostIds` adds a translucent copy of an element in its start pose
behind the stage's elements (`[data-mg-ghost]`, no element id, no pointer events). Only the
editor asks for it.

## Export (`packages/engine/src/export`, `apps/editor/build`)

```
three-orange-balls.html
├─ <style>                          html/body reset, first section's background
├─ <style id="mg-page-css">         PAGE_CSS
├─ <script type="application/json"> the project (images are data URLs); "<" written as <
└─ <script>                         runtime: engine + GSAP + ScrollTrigger, one minified IIFE
```

- `buildExportHtml(project, runtime)` (`html.ts`) assembles the file. It's pure string work, so
  it runs in the browser (Export button) and in Node (`pnpm sample:export`).
- `runtime.ts` is the IIFE's entry. It reads the JSON, `createPageView(document.body)`, sizes
  one screen to the window (`clientWidth` × `innerHeight`), then runs `createScrollPlayer`
  with the window as scroller. On resize it re-fits and refreshes; when
  `prefers-reduced-motion` changes it restarts the player.
- The editor gets the runtime from the `mg-page-runtime` Vite plugin
  (`apps/editor/build/pageRuntime.ts`): `import('virtual:mg-page-runtime')` resolves to the
  source of a separate Vite library build (format `iife`, minified, not written to disk). It
  is cached, and rebuilt in dev when engine or schema sources change. The dynamic import keeps
  it out of the editor's startup bundle.
- `apps/editor/scripts/export-sample.mjs` runs the same path through Vite's `runnerImport`
  to write `samples/three-orange-balls.html` from `src/sample/threeOrangeBalls.ts`. An e2e
  test fails if the committed file is stale.

## Editor (`apps/editor/src`)

```
model/        Pure operations on sections: geometry, transform (move/resize/rotate/scale),
              sectionOps (z-order, delete, transfer between sections), snap, clipboard,
              behavior (default move ranges, posed box, range snapping).
store/        documentStore (project + undo/redo + gestures + amend), uiStore (mode, selection,
              tool, guides…), actions (commands used by UI and shortcuts), pages (open, create, delete pages),
              selectors, sync.
storage/      ProjectStorage interface, Dexie (IndexedDB, database `mg-scroll`), autosave.
components/
  Canvas/     Canvas (hosts the engine page in a scroller), canvasGeom (screen ↔ stage mapping,
              mode switch with scroll keeping), gestures (move/resize/rotate/draw/marquee with
              snapping), Overlay (selection, handles, guides, section chips, motion paths),
              PreviewGuides (G in Preview), TextEditor.
  Panel/      FloatingPanel (placed beside the selection), ElementPanel, ScrollFields (appear,
              move, speed, feel; start pose fields), SectionPanel (incl. pin), PagePanel.
  Ruler/      ScrollRuler: page map, pinned bands, move bars with handles, appear dots and
              fade-out rings, drag a name to reorder sections, click to jump; read-only in
              Preview.
  fields/     NumberField (type or scrub), ColorField (palette swatches + custom), Segmented,
              SelectField, CheckField, SliderField.
  TopBar/     Pages (PagesMenu), tools, + Section, undo/redo, Style (PagePanel), Open sample, Export, Preview.
hooks/        useShortcuts.
lib/          image import/compression, pointer drag helper, file picker, exportPage.
sample/       threeOrangeBalls: the sample project, built from the data model.
build/        (outside src) pageRuntime: the Vite plugin that bundles the export runtime.
```

### Canvas and overlay

The engine renders into `.canvas__scroller`. The overlay is a sibling layer that doesn't
scroll; it re-measures section and stage positions with `getBoundingClientRect` on every
scroll frame (`useCanvasTick`) and converts stage coordinates with the current scale. This
keeps working when a section's frame is sticky (pinned, S2), because positions are measured,
not computed from scroll offsets.

Pointer gestures convert to the stage coordinates of the section they started in
(`clientToStage`). Dropping elements over another section moves them into it, keeping their
on-screen position. Snapping (`model/snap.ts`) offers section edges and center, screen lines
inside tall sections, and other elements' edges and centers, within 6 screen px. Moving near
the scroller's top or bottom edge auto-scrolls and re-runs the drag each frame.

**Set start pose** (`uiStore.poseEdit`) draws selected moving elements in their start pose: the
engine applies it via `RenderOptions.posedIds`, and the overlay draws the posed frame plus a
dashed outline of the end pose. Move, resize (uniform scale) and rotate gestures then write
`move.start` instead of the geometry.

**Motion path.** Otherwise a selected moving element is drawn in its end pose, and the engine
adds its start pose as a ghost (`ghostIds`). The overlay puts a clickable dashed outline on
the ghost and draws an SVG line from the start's center to the end's, with an arrowhead.
Clicking the ghost turns on `poseEdit`; where it overlaps the element, it starts a normal
move instead.

### Scroll ruler

`ScrollRuler` maps the whole page (`pageMap`) onto its own height. It re-renders on every
scroll tick. The window box's top edge marks the current scroll position, which is the same
thing a move's `from` / `to` measure. Bars write ranges through `setMoveRange`, which snaps
them (`model/behavior.setRange`) inside one gesture. Dragging a section's name computes an
insertion point from the section midpoints and commits `reorderSection` on drop. Appear dots
use the engine's `appearPoint` with the canvas's current layout.

### Edit / Preview

`uiStore.mode` is `edit` or `preview`. Preview removes the top bar, ruler, overlay and panels,
so the page fills the window, and starts the scroll player; leaving Preview destroys it. `setMode` stores the scroll position in screens. After the canvas
re-fits (`setViewport`), `restorePendingScroll` puts it back. Tab toggles the mode (not while
typing); Esc returns to Edit. In Preview, G toggles `uiStore.previewGuides`: `PreviewGuides`
draws section start and pin-release lines over the canvas, and the read-only ruler floats over
the page's right edge (absolutely positioned, so the canvas keeps its size).

### Undo / redo

`documentStore` keeps immutable project snapshots (`past`, `future`, limit 200). Every change
goes through `commit(recipe)` (immer). Continuous edits use a **gesture**: `beginGesture()`, any
number of `updateGesture(recipe)` calls (each re-applied to the starting state), then
`endGesture()` pushes one undo step. `amend(recipe)` corrects derived data with no undo step.
UI state is not undoable.

### Storage

`ProjectStorage` (`list / load / save / touch / remove`) is the only thing the editor knows about
persistence. Autosave writes 400 ms after the last change and waits for gestures to finish.

**Changing pages** (`store/pages.ts`). Autosave only knows the open page, so opening, creating
and Open sample all go through `leaveFor`: finish what is being typed, `autosave.saveNow()`,
prepare the next page, and repeat if anything changed meanwhile. If saving fails, the page stays
open. Operations run one at a time with editing blocked (`uiStore.switching`). Deleting the open
page first calls `autosave.hold()`, which cancels the pending save and waits for a running one, so
neither can write the page back. `touch` sets a row's `updatedAt` when a page is opened, so the
list is ordered by last use; the page's content isn't rewritten.
