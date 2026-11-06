# FrameFinder responsive grid layouts

## Goal

Make every multi-column layout in FrameFinder adapt to its available width and reduce visual gaps and orphaned items without changing the app's content or interaction order.

## Design

- Audit the workspace, settings controls, result layouts, batch progress, and action buttons for minimum track sizes, overflow, and uneven card heights.
- Keep structural grids (workspace, settings, controls, result rows) in normal reading order. Use responsive `minmax()`/`auto-fit` sizing and existing breakpoints rather than dense placement that can visually reorder keyboard or reading order.
- Use a CSS-only masonry-style column flow for Gallery result cards, whose variable heights currently create large blank spaces. Keep each card intact with `break-inside: avoid`; preserve DOM order for visual and assistive-technology order.
- Keep list and poster layouts as single-column layouts; make their inner card grids adapt at narrow widths.
- Preserve the current dark palette, typography, spacing character, result view controls, and app behavior. Do not add JavaScript layout measurement or dependencies.

## Scope

Update `styles.css` and, only if a selector/accessible layout hook is needed, `index.html`. Add lightweight regression checks for responsive/masonry class rules if they fit the existing test style; otherwise verify at narrow, tablet, and wide viewport sizes with a documented manual checklist.

## Verification

- Check a narrow phone, tablet, and wide desktop viewport.
- Confirm workspace columns collapse before they become cramped; settings and segmented controls do not overflow; result card content remains readable; Gallery cards pack vertically without large row-shaped holes; and focus/DOM order remains intuitive.
- Run `bun test` and `git diff --check`.
