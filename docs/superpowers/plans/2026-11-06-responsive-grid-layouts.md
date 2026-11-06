# Responsive Grid Layouts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make FrameFinder's workspace, settings, result-card, and gallery layouts adapt to content and viewport width with fewer visual gaps.

**Architecture:** Retain CSS Grid for structural layouts and responsive controls, using intrinsic track sizing to avoid cramped or overflowing columns. Switch only the variable-height Gallery cards to CSS multi-column masonry with unbreakable cards, preserving DOM/focus order and leaving list/poster modes unchanged.

**Tech Stack:** Static CSS, HTML, and Bun tests; no new JavaScript or dependencies.

## Global Constraints

- Keep structural grids in normal reading order; do not use dense placement that visually reorders controls or results.
- Use a CSS-only masonry-style column flow for Gallery result cards.
- Keep each Gallery card intact with `break-inside: avoid`; preserve DOM order for visual and assistive-technology order.
- Keep list and poster layouts as single-column layouts; make their inner card grids adapt at narrow widths.
- Preserve the current dark palette, typography, spacing character, result view controls, and app behavior.
- Do not add JavaScript layout measurement or dependencies.

---

## File map

- Modify `styles.css`: make workspace and settings tracks intrinsically responsive; change Gallery to masonry columns; adapt card internals and retain phone/tablet breakpoints.
- Create `tests/layout.test.js`: assert the key CSS layout contracts are present.
- No HTML or JavaScript changes are expected.

### Task 1: Add layout contract tests

**Files:**
- Create: `tests/layout.test.js`
- Test: `tests/layout.test.js`

**Interfaces:**
- Consumes: `styles.css` as the app's layout source.
- Produces: regression checks that structural grids use responsive tracks and Gallery uses non-reordering masonry columns with unbroken cards.

- [ ] **Step 1: Write the failing CSS contract tests**

Create `tests/layout.test.js`:

```js
import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';

describe('responsive layout rules', () => {
  test('uses intrinsic responsive sizing for the workspace and settings grids', async () => {
    const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
    expect(css).toContain('.workspace{grid-template-columns:minmax(min(100%,19rem),24.375rem) minmax(0,1fr)}');
    expect(css).toContain('.settings-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))}');
  });

  test('packs variable-height gallery cards without dense visual reordering', async () => {
    const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
    expect(css).toContain('.results.gallery{display:block;column-width:18rem;column-gap:10px}');
    expect(css).toContain('.results.gallery .result{break-inside:avoid;width:100%;margin:0 0 10px}');
    expect(css).not.toContain('grid-auto-flow:dense');
  });
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run: `bun test tests/layout.test.js`

Expected: FAIL because `styles.css` still uses fixed two-column settings and row-based Gallery layout.

### Task 2: Make structural grids adapt to their available width

**Files:**
- Modify: `styles.css`
- Test: `tests/layout.test.js`

**Interfaces:**
- Consumes: existing `.workspace`, `.settings-grid`, `.result`, and media-query rules.
- Produces: content-sized responsive columns with unchanged reading order and a masonry-flow Gallery.

- [ ] **Step 1: Replace workspace and settings track sizing**

Append focused overrides after the existing layout declarations:

```css
.workspace{grid-template-columns:minmax(min(100%,19rem),24.375rem) minmax(0,1fr)}
.settings-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))}
```

Keep the existing `@media(max-width:940px)` one-column workspace rule and full-span `.advanced`/`.layout-segmented` behavior. The settings grid should produce two columns in the normal sidebar and one column when its inner width cannot fit two 10rem tracks.

- [ ] **Step 2: Convert Gallery to CSS multi-column masonry**

Append:

```css
.results.gallery{display:block;column-width:18rem;column-gap:10px}
.results.gallery .result{break-inside:avoid;width:100%;margin:0 0 10px}
```

Remove or override the later mobile rule that resets Gallery to a two-column CSS Grid. Use a 10rem `column-width` and an 8px column gap under 600px; retain the mobile card thumbnail/body styling. Do not add `grid-auto-flow:dense`, fixed card heights, JavaScript measurement, or DOM reordering.

- [ ] **Step 3: Make result-card tracks shrink without overflow**

Update `.result` to use an intrinsic thumbnail track, `grid-template-columns:18px minmax(4rem,7rem) minmax(0,1fr)`, and set the base thumbnail width to `100%` with `max-width:112px`. Preserve the current 60px compact and 76px phone thumbnail overrides; remove the max-width cap for gallery and poster thumbnails so they can fill their media tracks. Keep list/poster outer layouts single-column.

- [ ] **Step 4: Run focused layout tests**

Run: `bun test tests/layout.test.js`

Expected: both CSS contract tests pass.

### Task 3: Verify app-wide layouts

**Files:**
- Verify: `styles.css`, `tests/layout.test.js`

- [ ] **Step 1: Run the complete test suite and whitespace check**

Run: `bun test && git diff --check`

Expected: all tests pass and the diff has no whitespace errors.

- [ ] **Step 2: Review responsive rules at representative widths**

Check the CSS rules at 360px, 768px, and 1280px viewport widths. Confirm workspace collapse before columns become cramped; settings controls fit without horizontal overflow; Gallery columns pack cards without row-shaped holes and preserve DOM order; compact/list/poster remain single-column; card thumbnails fit their tracks; and the existing palette and spacing remain unchanged.
