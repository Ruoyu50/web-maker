# Changelog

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
