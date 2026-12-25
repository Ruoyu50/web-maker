# Changelog

## Dots for Enter and Leave, wider marquee

### Editor
- **Dots:** an element that isn't selected shows a small pale dot where it enters from (filled) and
  where it leaves to (hollow), in the ruler's style. Press a dot to select that ghost, or drag it
  right away. Elements and handles over a dot come first.
- **Hovering** an element or one of its dots shows its ghosts and arrows faintly, except while
  something is being dragged, drawn or typed.
- **Marquee:** can start anywhere in the empty space around the page, also above and below it, and
  selects whatever it touches. A dot it touches selects that ghost. If the section it starts in has
  nothing in the frame, it takes what it touches in another section.

## Select and move together, pushpins on the ruler

### Editor
- **Pushpin** beside every section name on the ruler: filled while the section is pinned, an outline
  while it isn't. A click switches it without selecting the section or moving the page.
- **Pinning remembers.** Unpinning and pinning again brings back the length, the section's height and
  when things enter and leave (also through the section panel). Pinning for the first time spreads
  the moves of all elements in the section over the pinned stretch.
- **Select separately or together.** An element, its Enter and its Leave can each be selected, also
  several at once and across elements of a section. Dragging any of them moves all that is selected.
- **Drag an arrow** to move both its ends; hovering highlights them.
- **Shift:** a click adds or removes on release; a drag keeps to one axis, whether Shift is pressed
  before or during it, and never deselects.
- **Marquee:** takes ghosts too and keeps them on show; around nothing it changes nothing. Dragging
  from empty space between selected elements now draws a marquee instead of moving them.
- Clicking (without dragging) one of several selected things selects just that one.
- The element panel keeps clear of the arrows when there is room.

### Schema
- Sections have an optional `pinMemory`. Still version 4: pages without it open as they are.

### Engine
- With "reduce motion" on, an element that leaves fades out in place while it would leave.
- `samples/three-orange-balls.html` is regenerated; the page itself is unchanged.

## Enter, stay, leave

### Editor
- **Move while scrolling** is now two optional moves: **Enter** (where the element comes from) and
  **Leave** (where it goes). In between it stays where you put it. Scrolling up plays them backwards.
- **On the canvas:** a selected element shows a named, translucent ghost for each, with a dashed
  arrow. Drag the ghosts and the element directly; none of them moves the others. A selected ghost
  can be scaled, rotated, recolored and made more transparent. **Set start pose** is gone.
- **Space around the page:** in Edit the page is drawn smaller, with room on every side, so ghosts
  and elements can be dragged out of it and picked up again. Preview and the export fill the window
  as before, and the scroll position is still kept.
- **New moves** start just outside the page, Enter on the left and Leave on the right.
- **Ruler:** each moving element shows when it enters, stays and leaves. Drag the edges, a whole
  move, or the thin line in between (moves both). Leave can't start before Enter has ended.
- **Not pinned?** An element can't stay in place in a section that scrolls on. The panel says so
  and pins the section in one click.
- Turning on Leave shortens an Enter that fills the whole pinned stretch. Making a pinned stretch
  longer keeps a Leave at its end.

### Schema — version 4
- `move` is replaced by `enter` and `leave`, each `{ pose, from, to, clearWindow }`.
- **Migration 3 → 4:** a page's Move becomes Enter and plays exactly as before. Pages saved by this
  version can't be opened by earlier ones.

### Engine
- A pose outside the page is kept outside the window too, however wide it is (`windowShift`).
- Leave uses the feel's ease in reverse.
- `samples/three-orange-balls.html` is regenerated; it plays the same.

### Tests
- **Playwright (`e2e/enter-leave.spec.ts`, Chromium and WebKit):** independent drags and undo;
  ghosts outside the page, after a reload and in Preview; Enter only, Leave only and both, in
  Preview and in the exported file, forwards and backwards; the ruler; a version 3 page.

### Known gaps
- With "reduce motion" on, nothing moves, so an element that leaves stays in place unless its Leave
  is also transparent.

## Element panel — stays inside the canvas

- **Fixed:** opening **Advanced** could push the bottom of the element panel out of a short window.
  The panel now watches its own height (`ResizeObserver`) and is placed again whenever it changes.
  If it is taller than the canvas, it fills the height and scrolls.
- **Playwright (`e2e/floating-panel.spec.ts`):** all scroll options and Advanced open at 720 px and
  400 px; the panel moves once per change and is still hidden while dragging.

## Style panel — fixed height, new name

- **Fixed:** the page settings panel was squeezed to about 30 px, so only its title showed. Its
  height limit was a share of the button's height; it now comes from the window. In a very short
  window the panel stays inside and scrolls.
- **Renamed:** the top bar's **Page** button is now **Style** and the panel's title is **Page
  style**, so it isn't confused with **Pages**.
- **Playwright (`e2e/style-panel.spec.ts`):** everything in the panel is visible without scrolling
  at usual window heights; in a short window it stays inside and scrolls to the end.

## Pages — a list of your pages

### Editor
- **Pages** (top bar, next to the page name): a list of the pages saved in this browser, most
  recently used first, with the time and the open one marked. Open a page, make a **New page**, or
  delete one after a confirmation. The tool still opens straight into the last used page.
- **Open sample** no longer asks before opening: your page is in the list.
- **Deleting the open page** opens the most recent other page, or a new blank one.
- A newly opened page starts with an empty undo history, nothing selected, Set start pose off, and
  scrolled to the top.

### Fixed
- **Open sample could lose the last change.** Autosave runs 400 ms after a change and only saves
  the open page. Opening anything else now saves the open page first, including text still being
  typed. If saving fails, the page stays open and a message says so.
- A page that can't be read no longer gets replaced by a blank one without a word. A message names
  it, it stays in storage, and the next most recent page opens.
- An image that finishes loading after you opened another page isn't added to the wrong page.

### Storage
- Same database (`mg-scroll`) and same data version (3). `ProjectStorage.touch` updates when a page
  was last used without rewriting its content.
- `startAutosave` returns an `Autosave` object: `saveNow`, `isSaved`, `adopt`, `hold`, `release`,
  `stop`.

### Tests
- **Unit (`test/pages.test.ts`):** switching, creating and deleting; changes made just before, or
  while, leaving; saves pending or running during a delete; failing saves, reads and deletes.
- **Playwright (`e2e/pages.spec.ts`, Chromium and WebKit):** the same through the UI and the real
  IndexedDB, including reloads, a full disk and a damaged page.

### Known gaps
- Each **Open sample** adds another copy of the sample to the list.
- The same page open in two tabs: the last tab to save wins.

## Rename — MG Tool is now Web Maker

- **Product name** changed in the README, the editor's page title, the exported page's
  `generator` tag, the last line of the sample page, the user guide and the architecture doc.
  `samples/three-orange-balls.html` is regenerated.
- **Unchanged on purpose:** the IndexedDB name `mg-scroll` (saved pages would stop opening), the
  clipboard marker `mg-tool/elements`, the `@mg/` package names, the root package name, and the
  `mg-` CSS classes and variables.

## S3 — Export, sample page, guides, motion path

### Schema — version 3 (`packages/schema/src`)
- **`appear.fadeOut`** ("Fade out after"): a scroll position in screens into the section, the
  same measure as a move's `from` / `to`. Past it the element fades out; above it, it fades back
  in. null = it stays.
- **Migration 2 → 3:** every element gets `fadeOut: null`. S1 and S2 projects open unchanged.
- **Zod-free modules for the exported page:**
  - `page.ts`: `PAGE_WIDTH`, `SCREEN_HEIGHT`, `stageScreens`, `sectionScreens`, `stageHeight`,
    `pageMap`. Moved from `section.ts`.
  - `motion.ts`: `APPEAR_TYPES`, `FEELS`, `EASES`, `FEEL_PRESETS`, speed limits. Moved from
    `behavior.ts`.
  - `package.json` has `"sideEffects": false`, so the export bundles neither module's zod
    neighbours.
- **No overshoot on scrubbed moves:** `OVERSHOOT_EASES` (back, elastic), `MOVE_FEELS` (every
  feel but Bouncy), and `scrubEase()`, which swaps an overshooting ease for `power2.out`.

### Engine — `packages/engine/src`
- **Export (`export/`):**
  - `buildExportHtml(project, runtime)` writes one HTML file: the page CSS, the project as
    `<script type="application/json">` (with `<` escaped), and the runtime as one classic
    script. Nothing is fetched.
  - `runtime.ts` is the exported page's entry: it renders with `createPageView`, plays with
    `createScrollPlayer`, re-fits on resize, and follows changes to `prefers-reduced-motion`.
- **Player:**
  - **Fade out after:** a ScrollTrigger at `fadeOut` fades `MotionState.out` 0 → 1 on enter and
    back on leave-back, using the feel's duration and ease. If the page opens already past it,
    the element starts faded.
  - **Moves** use `scrubEase(feel.ease)`.
  - Appear and fade-out triggers end at the bottom of the page (`maxScroll + 1`), so they
    never count as "left".
- **`player/positions.ts`:** `elementInFrame`, `appearPoint` (where an Appear plays, in screens
  into the section) and `APPEAR_LINE`. Shared by the player and the ruler.
- **`RenderOptions.ghostIds`:** also draws these elements' start pose as a translucent copy
  (35%), behind everything. The copy has no element id and ignores the pointer. Used by the
  editor's motion path.
- **`MotionState.out`** and **`START_POSE`** in `motion/compose.ts`.

### Editor — `apps/editor/src`
- **Reorder sections on the ruler:** drag a section's name up or down. A blue line shows where
  it will land, and the drop is one undo step (`reorderSection`). A plain click selects the
  section and scrolls to its top.
- **Guides in Preview (G):**
  - Section start lines (green, with "starts at N · pinned for N"), plus a dashed red line
    where a pinned section lets go (`PreviewGuides`).
  - The scroll ruler, read-only, floats over the page's right edge, so the page doesn't
    re-lay out. Clicking it still jumps.
  - Hidden by default. A faint "G: guides" hint sits next to the Edit button.
- **Motion path:** a selected moving element shows its start pose as a ghost with a dashed
  outline, and a dashed line with an arrowhead toward the end pose. Clicking the ghost enters
  Set start pose; where the ghost overlaps the element, dragging still moves the element.
  While setting the start pose, the end pose is the dashed outline and the same arrow is shown.
- **Fade out after:** a checkbox plus an "After" field (screens) in the Scroll group.
  - Default: halfway through a pinned stretch; otherwise when the element's middle reaches
    the top quarter of the window (`defaultFadeOut`).
- **No Bouncy on moves:** for a moving element the Feel list leaves out Bouncy, and the ease
  list leaves out back and elastic. Turning Move on turns an overshooting feel into Smooth.
- **Ruler marks:** a dot where each Appear plays and a ring where an element fades out.
- **Top bar:**
  - **Open sample** loads "Three Orange Balls" as a new project, asking first if the page has
    content.
  - **Export** downloads `<page-name>.html` and shows its size. The runtime is bundled by the
    `mg-page-runtime` Vite plugin (`build/pageRuntime.ts`), a separate minified IIFE build of
    `export/runtime.ts`. It loads only when you export.
- **Sample project** (`sample/threeOrangeBalls.ts`): built from the data model with fixed ids;
  4 sections, 6 screens, the S1 palette.
  - `pnpm sample:export` writes `samples/three-orange-balls.html`.

### Docs
- New `docs/USER_GUIDE.md` (Chinese): building the sample step by step, from an empty page to
  export.
- `docs/CONCEPTS.md`: S3 entries 12–18.
  - Single-file export; tree-shaking.
  - Trigger points and reversing (Fade out after); why moves don't bounce.
  - The motion path; debug markers (G); page order is data order.
- README and ARCHITECTURE updated.

### Tests
- **Unit:**
  - schema: v2 → v3 migration;
  - engine: fade-out composition, ghost rendering, export HTML (escaping, nothing external),
    `appearPoint`, `scrubEase`;
  - editor (`test/s3.test.ts`): `defaultFadeOut`, file names, the sample's validity and
    reproducibility, reorder + undo, Move dropping Bouncy, Fade out on and off.
- **Playwright (`e2e/s3.spec.ts`, Chromium and WebKit):**
  - reordering by dragging a ruler name, with undo and click-to-go;
  - G showing and hiding the guides and the read-only ruler without changing the page width;
  - ruler dots and rings;
  - the motion path (ghost, arrow, click to set the start pose);
  - Export of the sample, opened offline from disk: it pins, moves and swaps captions like
    Preview, matches Preview's mid-pin pose, and respects reduced motion;
  - `samples/three-orange-balls.html` is up to date with the sample source and plays from disk.
- The S2 panel test now picks Heavy, and checks that Bouncy isn't offered for a move.

### Known gaps
- ~~No project list: after **Open sample**, the previous page stays in IndexedDB but can't be
  reopened from the UI.~~ Resolved: see **Pages** above.
- The caption swap's two captions overlap in Edit, because both show their normal pose there.
- The exported page sizes one screen to `window.innerHeight`. On phones, the address bar
  showing and hiding changes that height (desktop-first, as agreed).

## S2 — Scroll behaviors, feels, scroll ruler

### Schema — version 2 (`packages/schema/src`)
- **Section `pin`:** screens of scrolling the section stays pinned for; 0 means not pinned.
  - A pinned section's stage is always one screen, so `height` is ignored while pinned.
  - It takes 1 + pin screens of the page.
  - New helpers: `stageScreens`, `sectionScreens`, `pageMap` (where each section starts, in
    screens).
- **Element behaviors (`behavior.ts`):**
  - `appear`: `{ type: none | fade | rise | pop | scale, stagger }`.
  - `move`: `{ start: Pose, from, to }` or null.
    - The element's own geometry is the end pose. `Pose` is
      `{ dx, dy, scale, rotate, opacity, color }`, relative to that end pose.
    - `from` and `to` are scroll positions in screens. 0 is the moment the section's top
      reaches the top of the window; in a pinned section, 0 … pin is the pinned stretch.
  - `speed`: parallax, where 1 means the element moves with the page.
  - `feel`: `{ preset: smooth | snappy | bouncy | heavy | custom, duration, ease }`, with the
    presets in `FEEL_PRESETS`.
- **Migration 1 → 2:** sections get `pin: 0`. Elements get no appear, no move, speed 1 and the
  Smooth feel. S1 projects open unchanged.

### Engine — `packages/engine/src`
- **Pinning is CSS.** A pinned `<section>` is (1 + pin) screens tall, and its one-screen
  `.mg-frame` is `position: sticky; top: 0` (`.mg-frame--pinned`). Edit and Preview lay out
  identically, so Tab keeps the scroll position inside a pinned section too.
- **`motion/compose.ts`:** `composeVisual(el, { move, appear, parallax }, reduced)` turns the
  three behavior values into one `transform` (translate, rotate, scale), one opacity and one
  color. Behaviors therefore never overwrite each other's `transform`. Colors are mixed in RGB.
- **`player/scrollPlayer.ts`:** `createScrollPlayer(view, project, { scroller, reducedMotion })`.
  - **Move:** a 0→1 tween scrubbed by ScrollTrigger between `from` and `to`. The tween uses the
    feel's ease and trails the scroll by half of its duration.
  - **Parallax:** ScrollTrigger `onUpdate` offsets the element by (speed − 1) × its distance
    from the middle of the window. Inside a pinned section that distance stays constant while
    the section is pinned.
  - **Appear:** plays once its top crosses 90% of the window, and resets once it's below the
    window again.
  - **Stagger:** `ScrollTrigger.batch` per section; the batch plays top-to-bottom,
    left-to-right, 0.12 s apart.
  - **Positions** are computed from the page map, not measured, so sticky frames and
    transforms can't skew them.
  - **`destroy()`** puts every element back in its normal pose.
- **Reduced motion** (`prefers-reduced-motion: reduce`): appears become fades. Moves keep only
  opacity and color changes. Parallax is off.
- **`RenderOptions.posedIds`:** draws elements in their start pose. Edit mode uses it.

### Editor — `apps/editor/src`
- **Preview runs the scroll player** on the canvas (`Canvas.tsx`); leaving Preview restores
  the static page. Edit always shows normal poses.
- **Section panel:**
  - "Pin while scrolling" checkbox and "Pin for N screens".
  - Height shows "1 screen" while the section is pinned.
  - Shortening a pin clips moves that ran past it.
- **Element panel, "Scroll" group:**
  - **Appear** (None/Fade/Rise/Pop/Scale) and **Stagger with others**.
  - **Move while scrolling**, with **Set start pose** and From / To in screens.
  - **Speed** slider (0–2×) for parallax.
  - **Feel** (Smooth / Snappy / Bouncy / Heavy). **Advanced** shows duration and ease;
    editing either makes the feel Custom.
- **Set start pose:**
  - Turning on Move gives a default start pose (200 px lower) and enters this mode.
  - The selection is drawn in its start pose with an amber frame. A dashed outline and a line
    show where it ends.
  - Drag to move, corner handles to scale (uniform), outside a corner to rotate.
  - The panel swaps to the start pose's color, opacity, scale and rotation, plus Reset start
    and Done.
  - Esc or Done leaves the mode. The mode stays on while you click other moving elements.
- **Scroll ruler** (right of the canvas, Edit only):
  - The whole page top to bottom, with each section's name and background swatch.
  - Pinned stretches are hatched bands; moves are colored bars.
  - Drag a bar to shift its range, or its ends to change it. Ranges snap to 0.1 screen and to
    the pinned stretch's ends; one drag is one undo step.
  - Clicking or dragging anywhere else jumps the page there. The window box's top edge is the
    current scroll position.
- **Auto-scroll:** dragging an element within 48 px of the canvas's top or bottom edge (or past
  it) scrolls the page, and the element stays under the pointer.
- **Section chips** stay in view while a pinned section is on screen, and say "pinned N".

### Docs
- **New `docs/CONCEPTS.md`:** learning notes in Chinese, one entry per web concept, each with
  what it is, why the tool does it this way, a minimal example and where it lives in the code.
  - **S2 entries:** section containers; screens and vh; sticky pinning; scroll distance as
    the timeline; scrub; transform vs left/top; appear on enter; stagger; parallax; easing and
    feels; reduced motion.
- **Updated:** ARCHITECTURE and README.

### Tests
- **Vitest:**
  - Schema: 15 (page map, move validation, v1→v2 migration).
  - Engine: 12 (compose, pinned layout, posed rendering).
  - Editor: 29 (default ranges, posed box, range snapping).
- **Playwright, Chromium + WebKit (`e2e/scroll-behaviors.spec.ts`):** 5 new tests:
  - a pinned section stays at the top while its move plays, and plays in reverse on scroll up;
  - staggered cards pop in on enter; reduced motion keeps moves still;
  - ruler: section names, pin band, click-to-jump, dragging a bar end, undo;
  - panel: pin, appear + stagger, move, dragging the start pose, scale, feel preset → custom;
  - auto-scroll while dragging near the bottom edge.
- **Changed S1 test:** in the drop test, the drop point moved away from the canvas's bottom
  edge, which now auto-scrolls.
- **Totals:** 11 tests × 2 browsers, run twice: 44/44 passed.

### Known gaps
- **Feel on moves:** scrubbed moves use the feel's ease over the scroll range and trail the
  scroll by half the duration. A "Bouncy" move overshoots at the end of its range, not in time.
- **Start pose of several elements:** dragging moves all their start poses together. Scaling
  and rotating apply the same factor or angle to each, around each element's own center.
- **Panel overlap:** the floating panel can cover the dashed end-pose outline when the start
  pose is left of it.
- **No scroll indicator in Preview:** the ruler is Edit-only.

## S1 — Scrolling page canvas

New direction: one tool for building a simple scroll-driven page. The canvas is the page, and
Tab switches between Edit and Preview on that same canvas. The general slide/timeline editor
of M1–M3 is gone from the UI and from the code (git history keeps it).

### Removed
- **From the UI and the code:** tracks, In/Out/Emphasis/Loop, the effect library, triggers,
  timing, the bottom timeline, the play/scrubber preview overlay, playback templates, the hand
  tool, zoom/pan, the layer tree, groups, lock/hide, align/distribute, design tokens.
- **Engine modules:** `player/`, `timeline/`, `effects/`, `motion/`, `page/` (templates).
- **Editor files:** `play.html` and the second Vite entry.
- **Tests:** the e2e suites for all of the above.

### Schema — `packages/schema/src`
A new, smaller document, version 1.
- **Page:** the project holds `palette` (swatches), `type` (one font family plus H1, H2 and Body
  sizes), `sections` and `assets`.
- **Section:** `name`, `height` in screens (0.5–10), `background`, `elements`.
- **Elements:** `rect` (fill, corner radius), `ellipse` (shown as "Circle"), `text` (text, role
  h1/h2/body, color, align; its height follows the text) and `image` (fit, corner radius, alt).
  Geometry is in design pixels relative to the section.
- **Design frame:** one screen is `PAGE_WIDTH × SCREEN_HEIGHT` = 1440 × 900 design px.
- **Storage:** projects are stored in a new IndexedDB database, `mg-scroll`. Projects from the
  old prototype (`mg-tool`, schema v2) are not opened.

### Engine — `packages/engine/src/render`
- **`createPageView(host)`** renders the whole project as one tall page: sections stacked in
  order, nodes reused by id. The editor canvas (Edit and Preview) and the S3 export use it.
- **Layout:** one screen is exactly one viewport height, so every section height is a whole
  multiple of the viewport. Each section's stage is scaled to fit one screen (contain) and
  centered, and the section's background fills the full width. `setViewport(w, h)` sets the
  `--mg-vh` and `--mg-s` CSS variables.

### Editor — `apps/editor/src`
- **Canvas = page:** a vertical scroller holding the engine's page. The wheel scrolls it; there's
  no zoom.
- **Elements:**
  - Draw with R / O / T, or add images with the image button, drop or paste.
  - Move, resize, rotate, multi-select with Shift or a marquee, ⌘D duplicate, ⌫ delete,
    ⌘C/⌘X/⌘V, arrow-key nudge, ⌘[ / ⌘] stacking.
  - Double-click text to edit it in place.
  - Dropping an element on another section moves it into that section.
- **Snapping:** while moving and resizing, edges and centers snap to the section's edges, its
  center, every screen line inside a tall section, and other elements' edges and centers.
  Pink guides show the match; hold ⌘/Ctrl to turn snapping off.
- **Sections:**
  - Each section has a label chip in its top-left corner. Clicking the chip (or empty space in
    the section) selects it.
  - The section panel sets name, height in screens and background, and has move up/down,
    "Add below" and Delete. **+ Section** in the top bar adds one after the current section.
- **Floating panel:** sits beside the selected element (or at the right of a selected section),
  stays inside the canvas, and hides while you drag. Element fields: fill or color from the
  palette (or a custom color); corner radius; text style H1/H2/Body; align; image fit; opacity.
- **Page panel** (top bar → Page): font family, the three type sizes and the palette.
- **Edit / Preview:**
  - Tab (when not typing), the Preview button or the floating Edit button switch modes;
    Esc also returns to Edit.
  - Preview hides all editing UI, including the top bar, and the page fills the window.
  - The scroll position is kept both ways. It's stored in screens and every height is a
    multiple of the screen, so it survives the canvas changing size.
- **Undo:** `documentStore.amend()` records measured text heights without adding an undo step.

### Tests
- **Vitest:**
  - Schema: 12 (defaults, validation, migrations).
  - Engine: 5 (layout, page rendering and patching).
  - Editor: 25 (history including amend, storage, geometry, resize, z-order, section transfer,
    snapping).
- **Playwright, Chromium + WebKit (`e2e/page-editor.spec.ts`):** 6 tests × 2 browsers:
  - drawing and text with undo/redo;
  - snapping to the page center and to another element;
  - section height, background, order and delete;
  - dropping an element into another section;
  - Tab and the Edit button keep the scroll position both ways;
  - marquee, duplicate and delete.

### Known gaps
- **Small screens:** the stage is "contain"-scaled to one 1440 × 900 screen. On viewports
  narrower or taller than 16:10 the design gets letterboxed, and phones get a small page.
  There is no responsive layout.
- **Dragging:** the page doesn't auto-scroll when you drag near the top or bottom edge (fixed
  in S2), and scrolling with the wheel mid-drag doesn't move the element until the pointer moves.
- **Undo for new text:** creating a text box and typing into it are two undo steps.
- **Not built:** projects list, align buttons, "paste in place".

The M1–M3 entries below describe the earlier slide/timeline prototype.

## M3 — Playback templates

No schema change (still version 2): `section.template` and `templateOptions` existed since M1.

### Engine — `packages/engine/src`
- **Page runtime** (`page/page.ts`, `createPage(root, project, options)`): plays a whole project
  as one scrolling page, every section stacked in order, each driven by its template. It uses the
  window scroll, so the root should be the page body. The editor's page preview and (M4) the
  exported file both use it.
  - **Layout** (`page/layout.ts`): auto / click / scrollPinned sections fill the viewport
    (`100vh`) and scale the stage to fit ("contain"), letterboxed in the section background.
    scrollTrigger sections flow like a normal page: the stage fits the width and is never
    upscaled. Sizes are recomputed on every ScrollTrigger refresh (resize).
  - `horizontal` maps to scrollPinned and `stepper` to click until they get their own templates.
- **Templates** (`page/templates.ts`):
  - **auto**: plays once when the section's top crosses 75% of the viewport, so the first
    section plays on load.
  - **click**: the first step plays on entering; a click on the section or → plays the next
    one; ← plays the previous one backwards. Arrow keys go to the click section under the
    middle of the viewport. While more steps remain, the cursor is a pointer.
  - **scrollPinned**: ScrollTrigger pins the section for `scrollLength` viewport heights
    (default 3) and maps the scroll position onto the timeline (`seek`), so scrolling up plays
    it backwards and a jump lands on the exact frame.
  - **scrollTrigger**: there is no section timeline. Each element's entrance (with its emphasis)
    plays once when its resting top crosses 80% of the viewport. Batches stay one staggered
    group, triggered by their topmost member. Exits don't play.
- **Click steps** (`timeline/schedule.ts → Schedule.steps`): a stop at the start of every
  entrance that isn't "with previous", plus one at the start of each last "when next enters"
  exit (so it waits for its own click instead of leaving 1 s after the last entrance), plus the
  end. `player.tweenTo(t)` plays to a stop forwards or backwards.
- **Viewport groups** (`timeline/viewportGroups.ts`): splits a schedule into what plays on
  the section timeline and what waits for the viewport. Tracks with the "In viewport" trigger
  now really wait for it in every template, using their own line (default `top 80%`). Their
  loops start after the group plays. `createPlayer(…, { viewport })` modes: `timeline` (the
  editor's section preview, everything in order), `viewport`, and `all` (scrollTrigger).
- **Viewport checks** run once per animation frame while scrolling, from the element's
  position, not from ScrollTrigger callbacks. A jump past a trigger (fast scroll, `scrollTo`,
  End key) still plays it, and elements that can never reach their line because the page ends
  first play once the page is scrolled to the bottom.
- **Live loops:** `player.setLive(bool)`. Loops run while their section is on screen, even when
  the timeline is paused, step-driven or scroll-driven, and pause off screen.
- **Reduced motion** (`player/buildTrack.ts`): with `prefers-reduced-motion: reduce`, or
  `createPage(…, { reducedMotion: true })`, every entrance and exit becomes a plain linear fade
  with the same timing, so steps and scroll positions still match. Emphasis and loops don't move.
- **Fade property:** `fadeProperty: 'filter' | 'opacity'` (`motion/motionState.ts`). The
  default stays `filter: opacity()`; `opacity` exists only for the performance comparison below.
- ScrollTrigger is registered inside `createPage`, not on import, so the editor and its tests
  don't load it.

### Performance check: fading through `filter` vs `opacity`
`e2e/page/perf.spec.ts` fades 40 elements at once, first while they play by themselves and then
while a pinned section is scrubbed with fast wheel scrolling. It records frame intervals with
requestAnimationFrame, takes the median of three runs per mode, and fails if `filter` is more
than 25% (+2 ms) slower than `opacity`. Typical results on this machine:

| Run (headless) | `filter` mean / p95 (ms) | `opacity` mean / p95 (ms) |
|---|---|---|
| WebKit, playing | 16.7 / 29 | 17.1–17.9 / 31–32 |
| WebKit, scroll scrubbing | 16.7–16.8 / 29–30 | 16.8–17.1 / 29 |
| Chromium, both | 16.7 / 16.8 | 16.7 / 16.8 |

A one-off run with 150 elements in WebKit (`MG_PERF_COUNT=150`) gave the same picture. `filter`
is not slower, so fades stay on `filter` and no opacity wrapper was added. The perf tests run as
their own Playwright projects (`perf-chromium`, then `perf-webkit`) after the functional tests,
so nothing else competes for the CPU.

### Editor — `apps/editor/src`
- **Section settings** (Design tab, nothing selected): a one-line description of the chosen
  template, and **Scroll length** (in screens) for scroll stories.
- **Preview** now has two modes (`components/Preview`):
  - **Page** (top bar → Preview): the whole project, scrolled to the current section, in an
    iframe running `play.html`. That page is the engine without React or editor code, the same
    runtime M4 exports. Esc closes it, even with focus inside the page.
  - **This section** (timeline → ▶ Play): the M2 timeline preview with play / pause and a
    scrubber. Everything plays in order there, including viewport tracks.
- **`play.html`** (`src/play/main.ts`) is a second Vite entry. It loads a project sent by
  postMessage, or through `window.__mgLoad(project, options)` in tests, and runs `createPage`.
  It exposes `window.__mgPage`.
- **Timeline Alt-drag:** dragging a bar still moves every element chained after it. With Alt
  held, only that bar moves: the next element's lead track (its whole batch) shifts by the
  opposite amount (`model/tracks.ts → chainedAfter`). A next element with "At time" timing
  needs no compensation.
- **Fixes to M1/M2 behaviour found while testing:**
  - **Number fields:** focusing one and leaving without typing no longer commits. Before, it
    turned a preset feel into custom numbers, for example right after "Save feel as preset". The
    deferred select-on-focus no longer pulls focus back into a field you've left.
    (`fields/NumberField.tsx`)
  - **Layer tree:** a quick drop no longer gets lost. The drop position now comes from the drop
    event, and the dragged ids are kept in a ref, so a dragover and drop in the same frame both
    count. (`LeftPanel/LayerTree.tsx`, `LayerRow.tsx`)

### Tests
- Engine (Vitest, 50):
  - scheduler steps and viewport flags
  - viewport groups (batches, loops, `all` mode)
  - player `tweenTo`, viewport groups, live loops, reduced motion and the opacity fade mode
  - page runtime structure in jsdom (`test/page.test.ts`)
- Editor (Vitest, 47): Alt-drag compensation through `computeSchedule`; batch neighbours.
- Playwright: Chromium and WebKit for everything below.
  - `e2e/page/templates.spec.ts` uses one page that mixes all four templates. It covers:
    - auto plays on load, and a later section waits
    - click steps by click, → and ←, including the exit step
    - scrollPinned pins the section and maps scroll position to time, both ways
    - fast wheel flicks and instant jumps to the bottom and back leave every section consistent
    - scrollTrigger plays each element once
    - reduced motion
  - `e2e/page/perf.spec.ts`: the performance check above.
  - `e2e/editor/templates.spec.ts`:
    - pick a template, then the page preview plays it (click steps)
    - the preview shows every section and starts at the current one
    - Alt-drag vs plain drag on the timeline

## M2 — Engine + animation

### Schema — `packages/schema/src`
- **Project version 2.** Sections get `sequence: string[]`, the timeline order of animated
  elements ("after previous" / "with previous" refer to it). Missing elements follow in document
  order and unknown ids are ignored, so deleting or pasting never has to update it.
  Migration `1 → 2` adds an empty sequence (`migrate.ts`); older projects open unchanged.
- `createStagger(target, batchId?)`: default stagger is left to right, 0.1 s apart (`defaults.ts`).

### Engine — `packages/engine/src`
- **Motion layer** (`motion/motionState.ts`): GSAP tweens plain per-node value objects, written to
  CSS properties the renderer never sets (`translate`, `scale`, `filter`, `clip-path`). Rendering
  and animation never overwrite each other, and an element's own rotation and opacity are kept.
  In/out, emphasis and loop use separate channels, so they stack.
- **Effects** (`effects/`), each with parameter metadata the editor draws controls from:
  - In / out (`inOut.ts`): Fade, Slide (from left / right / top / bottom by a distance, or a custom
    offset from the canvas marker; optional fade), Scale (from 0.6, optional fade), Blur fade
    (16 px), Mask reveal (wipe from a side). Each effect only defines its "away" state: in tweens
    from it to rest, and out from rest to it with a mirrored ease (`power2.out` → `power2.in`).
  - Text (`text.ts`, SplitText): Per character (0.03 s apart), Per word (0.08 s apart). Each unit
    fades in and rises 0.5 em. Offered only when every element in the selection is text.
  - Emphasis: Pulse (+8 %). Loops: Breathe (+4 %, 3 s period), Float (12 px, 3 s period).
  - Feel `extra.distance` scales movement (Light 0.8×, Heavy 1.2×).
  - Unknown effects, or text effects on non-text elements, fall back to the kind's basic effect.
- **Scheduler** (`timeline/schedule.ts`): turns tracks into start times. It is pure data, used by
  both the player and the editor's timeline.
  - Order: for each element in sequence order, its in, then emphasis, then out tracks.
  - Timing:
    - After previous = previous end + delay.
    - With previous = previous start + delay.
    - At time = absolute.
    - When next enters (out default) = the next in-track's start. If there is none, the out waits
      for everything else and leaves at least 1 s after the element's own entrance.
  - A batch is one item at its first member's position, its members staggered by order and
    interval. A group set to "Each child" staggers its children.
  - Loops start once their element has entered and don't count toward the section's length.
  - Stagger orders (`staggerOrder.ts`): left→right, right→left, top→bottom, bottom→top, center
    out, edges in, random (seeded, so it is the same in preview and export), and timeline order.
- **Player** (`player/player.ts`): one paused GSAP master timeline per section.
  - Controls: `play`, `pause`, `restart`, `seek`, `time`, `isPlaying`, `motionOf`, `destroy`.
  - `destroy` reverts text splits and clears all motion CSS.
  - Loops run on their own repeating timelines, synced to the master's position.
  - Click and hover tracks get paused timelines driven by DOM events: click restarts; hover plays,
    and leaving reverses.
  - Elements with an in-track sit in their away state from time 0.

### Editor — `apps/editor/src`
- **Animate tab** (`components/Inspector/AnimateTab.tsx`, `animate/`):
  - Add In / Out / Emphasis / Loop to the selection. Two or more elements get one track each,
    sharing a batch id and staggered.
  - A new out-track reuses the element's in-effect, params and feel, so it leaves the way it came.
  - Each track, or each whole batch, is one card, top to bottom: effect picker → basic params
    (e.g. slide "From") → feel → timing and trigger → stagger → Advanced.
  - Effect picker: tiles that play the effect on a tiny engine stage while hovered
    (`EffectPreview.tsx`).
  - Feel: chips for every preset, plus Custom.
  - Advanced (`AdvancedFields.tsx`):
    - Duration, ease (with a curve plot), delay or start time, and the effect's finer params
      (distance, blur, unit delay, rise…).
    - Changing duration or ease switches the track to custom numbers. "Save feel as preset" turns
      them into "My feel N".
  - Triggers: With section, On click, On hover, In viewport. Viewport plays with the section
    until M3.
  - Each card has an enable checkbox and a delete button.
- **Batches** (`model/tracks.ts`, `store/trackActions.ts`):
  - A batch card shows ×N and an **Edit as batch / Edit this one** toggle (batch is the default).
  - Batch mode applies effect, feel, timing, trigger, stagger, enable and delete to every member,
    including members that aren't selected.
  - "Edit this one" picks a member; its first change applies to it alone and detaches it from the
    batch. A batch left with one member stops being a batch.
  - Copy/paste and duplicate give copied batch tracks a new batch id.
- **Groups**: a group's track can animate the whole group or each child, with stagger.
- **Canvas markers** (`components/Canvas/MotionMarkers.tsx`):
  - Shown while the Animate tab is open, for slide tracks on the selection.
  - A dashed ghost of the element, labeled "In" (where it comes from) or "Out" (where it goes),
    joined to the element by a line.
  - Dragging a marker sets a custom offset, in one undo step. Shift locks the axis. In batch
    mode every member's marker moves.
- **Timeline** (`components/Timeline/`):
  - Expand it to see one row per animated element in timeline order. Each bar shows in (green),
    hold (grey), out (red), emphasis (yellow) and loop (dotted).
  - Drag a bar sideways to shift the element's lead track: its delay, or its start time for
    "At time". The drag snaps to 0.05 s, is one undo step, and follows batch mode.
  - Drag ⠿ up or down to reorder; this writes `section.sequence`.
  - The header shows the section length and has a ▶ Play button.
- **Preview** (`components/Preview/`): plays the current section with the real engine and starts
  automatically. Controls: play/pause (Space), restart, a scrubber and the time.

### Tests
- Engine:
  - Scheduler: every timing mode, sequence order, batches, children stagger, text durations,
    loops, disabled and click tracks, stagger orders.
  - Player in jsdom: seeks every effect and checks motion values and CSS, word split and revert,
    click trigger, seek/resume rules, destroy.
- Editor: track model and batch editing, through the real store (immer).
- Playwright `e2e/editor/animate.spec.ts` covers:
  - Adding tracks and setting effect, direction, feel and the advanced numbers.
  - Saving a feel preset.
  - Batch, stagger, and "Edit this one" detaching a member.
  - Hover previews.
  - Marker drag and undo.
  - Timeline delay drag and reorder.
  - Preview playback and seek.
  - Enable, delete and undo.

## Known gaps (M1–M3 prototype, superseded by S1)

From M1:
- **Clipboard:** it is in-memory only, so copying between browser tabs doesn't work. The OS
  clipboard isn't written. Pasting an image from the OS clipboard works but has no e2e test.
- **Paste position:** paste and duplicate always offset by +20 px; there is no "paste in place".
- **Projects:** there is no project switcher. Storage can list projects, but the editor always
  opens the last one.
- **Text and fonts:** text boxes are a fixed size, with no auto-height. The "Inter" font token
  isn't loaded, so text falls back to system-ui until font loading lands.
- **Not built yet:** snapping, smart guides, text auto-size.

From M2:
- **Markers:** canvas markers exist only for slides. Other effects have no on-canvas handle.
- **Triggers:**
  - Click and hover tracks play only in Preview and export, not on the editor canvas, and the
    timeline doesn't draw them.
  - Clicking a target other than the element itself (`trigger.targetId`) isn't exposed in the UI.
- **Not built yet:**
  - Scroll and interaction track kinds (hover-scale etc.): Add track doesn't offer them.
  - Keyframes and the expanded timeline.
  - Copy/paste of animation on its own.
  - Editing or renaming saved feel presets; only "Save feel as preset" exists.
  - Single-element trial play on the canvas.
- **Ungroup:** a group's own tracks are lost when it's ungrouped (unchanged from M1).

From M3:
- **Templates:**
  - `horizontal` and `stepper` play as scrollPinned and click.
  - Section transitions (`section.transition`) aren't played yet; sections simply follow each
    other down the page.
- **Click to advance:**
  - Only → and ← step. Space, ↓ and Page Down keep scrolling the page.
  - There's no step indicator; `templateOptions.showProgress` is unused.
- **Scroll stories:**
  - Scrubbing is locked to the scroll position (no smoothing).
  - The scroll length is in viewport heights only.
- **scrollTrigger:**
  - Exits are skipped.
  - The viewport line (80%) isn't editable in the UI. A viewport track's own `start` is used,
    but only its viewport part ("80%"); the element part is always its top.
- **Reduced motion:**
  - It's read once when the page loads.
  - The editor has no switch to preview it; use the OS setting, or the `reducedMotion` option.
- **Preview:** the page preview doesn't update live; close and reopen it after edits.
- **M4 notes:**
  - The exported page must contain only the engine and GSAP (`play.html` already proves the
    runtime builds without React or editor code).
  - Today that chunk is 249 kB raw / 86 kB gzipped: engine, GSAP, ScrollTrigger, SplitText and
    the schema package including zod. The export can probably drop zod by validating at export
    time instead of in the page. To measure in M4.

## M1 — Foundation

### Workspace
- pnpm monorepo, TypeScript strict (`tsconfig.base.json`, incl. `noUncheckedIndexedAccess`).
- `packages/schema`, `packages/engine`, `apps/editor`; Vitest per package; Playwright at the root
  (`playwright.config.ts`, tests in `e2e/`, Chromium + WebKit).

### Schema — `packages/schema/src`
- Full data model for all milestones: project, tokens, feel presets, sections (all six playback
  templates), elements (rect, ellipse, text, image, group, svg, video), tracks (all six kinds,
  effect + params, feel, trigger, timing, stagger, keyframes). See `docs/ARCHITECTURE.md`.
- Validation with zod plus cross-reference integrity checks (`integrity.ts`).
- Factories with defaults (`defaults.ts`): 1920 × 1080 white section, gray shapes, 48 px text on
  the "Body" font token, built-in feels Light / Heavy / Bouncy / Smooth (default: Smooth).
  New elements have no tracks. `createTrack('out')` defaults to `withNextIn` timing.
- `migrateProject()` with a version registry (`migrate.ts`); tree helpers (`tree.ts`);
  token/feel resolvers (`resolve.ts`).

### Engine — `packages/engine/src/render`
- Keyed DOM stage renderer used by the editor canvas and the preview (and later the export).
  Editor vs player mode for hidden/locked/clipping behavior.

### Editor — `apps/editor/src`
- **Shell**: top bar (project name — click to rename, undo/redo, save status, tools,
  Preview, Export placeholder), left panel (sections + layer tree), canvas, inspector with
  Design / Animate tabs, collapsed timeline bar. (`components/`)
- **Canvas** (`components/Canvas`): zoom with ⌘/Ctrl + wheel or pinch around the cursor, pan
  with wheel / Space-drag / middle mouse / Hand tool (H); fits the stage on section change.
  Zoom controls bottom-right (click % to fit).
- **Create**: Rectangle (R), Ellipse (O), Text (T) — drag to size, click for default size,
  Shift for square. Text opens in-place editing. Image via toolbar / ⇧⌘K / drop on canvas /
  paste: downscaled to 2400 px max side, re-encoded (JPEG stays JPEG, else WebP, PNG fallback;
  original kept if smaller), stored inline. SVGs kept as-is. (`lib/images.ts`)
- **Select**: click selects the top-level item; inside a group, double-click enters it;
  ⌘/Ctrl-click selects deep. Shift-click toggles. Marquee from empty space (Shift adds).
  Locked/hidden elements aren't pickable on canvas (but are in the layer tree). Esc selects
  the parent, Enter selects children, ⌘A selects all siblings.
- **Transform**: drag to move (Shift locks axis; drag empty space inside a multi-selection's
  bounds moves it), 8 resize handles (Shift = keep aspect, Alt = from center; images keep
  aspect by default and Shift frees it), rotate from just outside a corner (Shift snaps 15°).
  A single element resizes in its own rotated frame; multi-selections and groups scale from
  their bounds. Arrow keys nudge 1 px (Shift 10). (`model/transform.ts`, `Canvas/gestures.ts`)
- **Edit**: delete, duplicate (⌘D, +20 px), copy/cut/paste (⌘C/X/V, paste cascades +20 px,
  keeps tracks and needed assets, new ids), group (⌘G) / ungroup (⇧⌘G), lock (⇧⌘L), hide
  (⇧⌘H), bring forward/backward (⌘] / ⌘[), to front/back (⇧⌘] / ⇧⌘[), align (⌥A/H/D,
  ⌥W/V/S — to the stage for a single item, to the selection bounds otherwise) and distribute
  (⌥⇧H / ⌥⇧V, 3+ items). (`store/actions.ts`, `model/structure.ts`, `model/align.ts`)
- **Layer tree**: front-most first, nested groups (collapsible), double-click to rename, lock /
  hide toggles on hover, drag to reorder (top/bottom half = in front/behind, middle of a group
  = into it). Hover highlights on canvas.
- **Sections**: add, select, rename (double-click), move up/down, delete (keeps ≥1).
- **Design tab**: Layout (X, Y, W, H, rotation, opacity), Fill & stroke (rect/ellipse; radius
  for rects), Text (content, font — tokens + system fonts, size, weight, line height, letter
  spacing, color, align), Image (fit, radius, alt text). Shows only groups every selected
  element has; differing values show "Mixed". Labels scrub by dragging (Shift ×10), inputs
  accept Enter / ↑↓. Colors: picker, any CSS color, or a project color token.
  With nothing selected: section playback template, stage size presets, background.
- **Animate tab / timeline**: placeholders until M2.
- **Preview**: renders the current section full-window with the engine in player mode (Esc).
- **Undo/redo** for every document change; drags and scrubs are one step each.
  (`store/documentStore.ts`)
- **Autosave** to IndexedDB 400 ms after changes; opens the last project on launch.
  (`storage/`)
