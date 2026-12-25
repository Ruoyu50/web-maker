# Web Maker

A local web app for building a simple, visually strong scroll-driven web page, and checking it
instantly: Tab switches between Edit and Preview on the same canvas and keeps your scroll
position. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/CHANGELOG.md](docs/CHANGELOG.md).

## Requirements

- Node 22+
- pnpm 9 (`corepack enable` gives you the version pinned in `package.json`)

## Run

```sh
pnpm install
pnpm dev            # editor at http://localhost:5173
```

Pages autosave to the browser's IndexedDB; the last used page opens on launch.

## Use

- **The canvas is the page.** Scroll it like a web page. Each section has a label in its
  top-left corner. While editing there is empty space around the page, so things can be placed
  outside it; Preview and the export fill the window.
- **Sections:** **+ Section** adds one after the current section. Click a section's label (or
  empty space in it) to set its name, height in screens and background, move it, or delete it.
- **Elements:**
  - **R** rectangle, **O** circle, **T** text: drag on the page, or click for a default size.
  - The image button (or drop or paste an image) adds a picture.
  - Drag to move, use the handles to resize or rotate, and double-click text to edit it.
  - **Selecting:** click selects one thing, an element or an Enter / Leave ghost. **Shift**-click
    adds or removes one; dragging from empty space selects everything in the frame, ghosts on show
    included (with **Shift**, it adds). Dragging any selected thing moves them all, within one
    section. Clicking empty space deselects. Elements that aren't selected show a dot where they
    enter from (filled) and leave to (hollow): hover to see the ghosts, press to select or drag one.
  - Hold **Shift** while dragging to keep to one axis.
  - Things snap to the section's edges and center and to other elements; hold ⌘ to turn
    snapping off.
  - Drop an element on another section to move it there. Drag near the top or bottom edge and
    the page scrolls along.
- **Style:** the small panel next to the selection sets colors from the page palette, corner
  radius, text style (H1 / H2 / Body), align and opacity. **Style** in the top bar sets the font,
  the three type sizes and the palette.
- **Scroll behaviors:**
  - **Pin:** in the section panel, tick **Pin while scrolling** and set how many screens it
    stays, or click the pushpin beside its name on the scroll ruler. Unpinning and pinning again
    brings back the length, the height and when things enter and leave.
  - **Appear:** in the element panel's **Scroll** group: Fade, Rise, Pop or Scale as the
    element comes into view. **Stagger with others** makes elements that enter together
    appear one after another.
  - **Enter, stay, leave:** the element stays where you put it. Tick **Enter** and it comes from
    somewhere else, tick **Leave** and it goes somewhere else; use either or both. They play as
    the page scrolls down, and backwards as it scrolls up. With the element selected, each shows
    as a translucent ghost with its name and a dashed arrow. Drag the ghosts and the element
    independently, also right out of the page, or drag an arrow to move both its ends. A
    selected ghost can be scaled (corners), rotated, recolored and made more transparent;
    **Esc** goes back to the element.
    An element can only stay in place in a pinned section: the panel says so if it isn't, and
    pins it in one click.
  - **Speed:** parallax. Below 1× the element lags (feels far); above 1× it runs ahead.
  - **Feel:** Smooth / Snappy / Bouncy / Heavy. **Advanced** shows duration and ease.
  - **Fade out after:** fades the element out once the page has scrolled that many screens into
    its section, and back in above that point (e.g. a caption swap).
- **Scroll ruler** (right side): the whole page with section names, pinned stretches and, for
  each moving element, when it enters, stays and leaves. Drag the edges to change them. The
  pushpin beside a name pins the section or stops pinning it. Dots mark where things appear, rings
  where they fade out. Drag a section's name to reorder sections; click it to go
  there. Click anywhere else to jump there.
- **Preview:** press **Tab** (or the Preview button) to hide all editing UI and scroll the page
  as a visitor would, with all behaviors playing. **G** shows or hides guides (section lines
  and the ruler). **Tab** or **Esc** returns to Edit at the same place.
- **Export:** the top bar's **Export** downloads one self-contained HTML file (page, engine,
  GSAP and images inlined). It works offline from a double-click and respects reduced motion (nothing
  moves; what would leave fades out in place).
- **Pages:** **Pages** next to the page name lists every page saved in this browser, most recently
  used first. Open one, make a **New page**, or delete one (✕, asks first; it can't be undone).
  The open page is saved before another one opens; if that fails, it stays open and says so.
- **Sample:** **Open sample** opens "Three Orange Balls" as a new page; go back to yours through
  **Pages**. Its export is
  [samples/three-orange-balls.html](samples/three-orange-balls.html); regenerate it with
  `pnpm sample:export`.
- **Shortcuts:** ⌘Z / ⇧⌘Z undo/redo, ⌘D duplicate, ⌘C / ⌘X / ⌘V, ⌫ delete, arrows nudge
  (⇧ ×10), ⌘[ / ⌘] stacking.

A step-by-step walkthrough (in Chinese) that builds the sample from an empty page:
[docs/USER_GUIDE.md](docs/USER_GUIDE.md). Learning notes (in Chinese) on the web concepts the
tool uses: [docs/CONCEPTS.md](docs/CONCEPTS.md).

## Test

```sh
pnpm test           # Vitest: schema, engine (page renderer in jsdom), editor model/store/storage
pnpm typecheck      # tsc --noEmit in every package
pnpm e2e:install    # once: download Playwright's Chromium + WebKit
pnpm test:e2e       # Playwright in Chromium and WebKit (starts the dev server)
```

## Layout

```
packages/schema   data model, validation, migrations
packages/engine   page renderer and scroll behaviors (GSAP ScrollTrigger); shared by editor and export
apps/editor       React editor (build/: the export runtime's Vite plugin; scripts/: sample export)
e2e/              Playwright tests
samples/          the sample page, exported
docs/             architecture, changelog, user guide, concepts
```
