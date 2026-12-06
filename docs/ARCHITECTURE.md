# Architecture

MG Tool builds one kind of thing: a simple, visually strong **scroll-driven web page**, and
exports it as a single self-contained HTML file. Its defining feature is that one key (Tab)
toggles between Edit and Preview on the same canvas, keeping the scroll position.

The earlier general-purpose design (slides, tracks, timeline) is in
[`/MG Tool 应用架构设计.md`](../MG%20Tool%20应用架构设计.md) and in git history (M1–M3); it no longer
describes the code.

## Principles

- **The canvas is the page.** There is no separate stage or preview window. Edit and Preview
  render the same DOM through the same engine; Edit only adds an overlay.
- **Few concepts.** Sections, elements and (from S2) three behaviors: pin, appear and move while
  scrolling. Presets first; numbers behind an "Advanced" disclosure.
- **One engine.** The editor canvas and the exported page both render through
  `packages/engine`, so they always match.

## Packages

```
packages/schema     Types, zod validation, defaults, migrations. No DOM.
packages/engine     Pure TS, no React. Renders a project as a scrolling page (and from S2 plays
                    its scroll behaviors with GSAP ScrollTrigger).
apps/editor         React + Vite + Zustand editor.
e2e/                Playwright tests (Chromium + WebKit).
```

Dependency direction: `editor → engine → schema`. The engine and schema never import React or
the editor. Workspace packages are consumed as TypeScript source.

## Data model (`packages/schema/src`, version 1)

```
Project
├─ version, id, name, createdAt, updatedAt
├─ palette   string[]                         swatches offered by every color field
├─ type      { family, h1, h2, body }         each role: size, weight, lineHeight, letterSpacing
├─ assets    Asset[]                          images inline as data URLs
└─ sections  Section[]                        top to bottom, ≥ 1
   ├─ name, height (screens), background
   └─ elements Element[]                      back to front
      ├─ type: rect | ellipse | text | image
      ├─ name, x, y, width, height, rotation, opacity
      └─ style: rect {fill, radius} · ellipse {fill} · text {text, role, color, align}
                image {assetId, fit, radius} (+ alt)
```

- **Design frame.** One screen is 1440 × 900 design pixels (`PAGE_WIDTH`, `SCREEN_HEIGHT`).
  A section `height` of 2 gives a stage of 1440 × 1800. Element geometry is relative to its
  section's stage.
- **Text height is derived.** The renderer lets text boxes grow with their content; the editor
  copies the measured height into the model (`documentStore.amend`, no undo step) so selection
  and snapping use the real box.
- **Z-order is array order**; there is no z field.
- **Versioning.** `migrateProject(raw)` upgrades stored documents through the `migrations`
  registry and validates them. Storage goes through it.

## Engine (`packages/engine`)

`createPageView(host)` → `{ root, layout, update(project), setViewport(w, h), sectionNode(id),
stageNode(id), elementNode(id), destroy() }`.

```
.mg-page                         --mg-vh (one screen, CSS px), --mg-s (design → CSS scale)
└─ section.mg-section            height: height × --mg-vh; background color; full width
   └─ .mg-frame                  the visible box of the section (from S2: sticky when pinned)
      └─ .mg-stage               1440 × height·900 design px, scaled by --mg-s, centered
         └─ .mg-el               one node per element, reused by id
```

**Layout.** `computeLayout(viewportW, viewportH)`: one screen equals one viewport height, and
the scale fits one design screen into the viewport ("contain"). Every vertical distance on the
page is a whole multiple of the viewport height, so a scroll position expressed in screens
means the same thing at any window size. That is what lets Edit and Preview, whose canvases
differ in size, keep the scroll position.

The page CSS (`PAGE_CSS`) is injected once per document and will be inlined into the export.

## Editor (`apps/editor/src`)

```
model/        Pure operations on sections: geometry, transform (move/resize/rotate/scale),
              sectionOps (z-order, delete, transfer between sections), snap, clipboard.
store/        documentStore (project + undo/redo + gestures + amend), uiStore (mode, selection,
              tool, guides…), actions (commands used by UI and shortcuts), selectors, sync.
storage/      ProjectStorage interface, Dexie (IndexedDB, database `mg-scroll`), autosave.
components/
  Canvas/     Canvas (hosts the engine page in a scroller), canvasGeom (screen ↔ stage mapping,
              mode switch with scroll keeping), gestures (move/resize/rotate/draw/marquee with
              snapping), Overlay (selection, handles, guides, section chips), TextEditor.
  Panel/      FloatingPanel (placed beside the selection), ElementPanel, SectionPanel, PagePanel.
  fields/     NumberField (type or scrub), ColorField (palette swatches + custom), Segmented,
              SelectField.
  TopBar/     Tools, + Section, undo/redo, Page, Preview.
hooks/        useShortcuts.
lib/          image import/compression, pointer drag helper, file picker.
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
inside tall sections, and other elements' edges and centers, within 6 screen px.

### Edit / Preview

`uiStore.mode` is `edit` or `preview`. Preview removes the top bar, overlay and panels, so the
page fills the window. `setMode` stores the scroll position in screens. After the canvas
re-fits (`setViewport`), `restorePendingScroll` puts it back. Tab toggles the mode (not while
typing); Esc returns to Edit.

### Undo / redo

`documentStore` keeps immutable project snapshots (`past`, `future`, limit 200). Every change
goes through `commit(recipe)` (immer). Continuous edits use a **gesture**: `beginGesture()`, any
number of `updateGesture(recipe)` calls (each re-applied to the starting state), then
`endGesture()` pushes one undo step. `amend(recipe)` corrects derived data with no undo step.
UI state is not undoable.

### Storage

`ProjectStorage` (`list / load / save / remove`) is the only thing the editor knows about
persistence. Autosave writes 400 ms after the last change and waits for gestures to finish.
