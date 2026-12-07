# MG Tool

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

Projects autosave to the browser's IndexedDB; the last edited project opens on launch.

## Use

- **The canvas is the page.** Scroll it like a web page. Each section has a label in its
  top-left corner.
- **Sections:** **+ Section** adds one after the current section. Click a section's label (or
  empty space in it) to set its name, height in screens and background, move it, or delete it.
- **Elements:**
  - **R** rectangle, **O** circle, **T** text: drag on the page, or click for a default size.
  - The image button (or drop or paste an image) adds a picture.
  - Drag to move, use the handles to resize or rotate, and double-click text to edit it.
  - Things snap to the section's edges and center and to other elements; hold ⌘ to turn
    snapping off.
  - Drop an element on another section to move it there. Drag near the top or bottom edge and
    the page scrolls along.
- **Style:** the small panel next to the selection sets colors from the page palette, corner
  radius, text style (H1 / H2 / Body), align and opacity. **Page** in the top bar sets the font,
  the three type sizes and the palette.
- **Scroll behaviors:**
  - **Pin:** in the section panel, tick **Pin while scrolling** and set how many screens it
    stays.
  - **Appear:** in the element panel's **Scroll** group: Fade, Rise, Pop or Scale as the
    element comes into view. **Stagger with others** makes elements that enter together
    appear one after another.
  - **Move while scrolling:** the element's normal position is where it ends. **Set start
    pose** lets you drag, scale (corners), rotate and recolor it into where it starts.
  - **Speed:** parallax. Below 1× the element lags (feels far); above 1× it runs ahead.
  - **Feel:** Smooth / Snappy / Bouncy / Heavy. **Advanced** shows duration and ease.
- **Scroll ruler** (right side): the whole page with section names, pinned stretches and one bar
  per move. Drag a bar or its ends to change when the move happens. Click anywhere on it to
  jump there.
- **Preview:** press **Tab** (or the Preview button) to hide all editing UI and scroll the page
  as a visitor would, with all behaviors playing. **Tab** or **Esc** returns to Edit at the
  same place.
- **Shortcuts:** ⌘Z / ⇧⌘Z undo/redo, ⌘D duplicate, ⌘C / ⌘X / ⌘V, ⌫ delete, arrows nudge
  (⇧ ×10), ⌘[ / ⌘] stacking.

Export and the sample project arrive in S3. Learning notes (in Chinese) on the web concepts the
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
apps/editor       React editor
e2e/              Playwright tests
docs/             architecture and changelog
```
