# Changelog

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

## Known gaps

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
  - "In viewport" plays with the section timeline until scroll templates arrive (M3).
  - Click and hover tracks play only in Preview and export, not on the editor canvas, and the
    timeline doesn't draw them.
  - Clicking a target other than the element itself (`trigger.targetId`) isn't exposed in the UI.
- **Not built yet:**
  - Scroll and interaction track kinds (hover-scale etc.): Add track doesn't offer them.
  - Keyframes and the expanded timeline.
  - Copy/paste of animation on its own.
  - Editing or renaming saved feel presets; only "Save feel as preset" exists.
  - Single-element trial play on the canvas.
  - Reduced motion (M3).
- **Ungroup:** a group's own tracks are lost when it's ungrouped (unchanged from M1).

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
