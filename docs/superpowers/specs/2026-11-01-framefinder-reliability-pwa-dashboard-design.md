# FrameFinder reliability, PWA, and dashboard redesign

**Date:** 2026-11-01
**Status:** Approved for implementation
**Deployment target:** Static Vercel project connected to the private repository; no server or build step

## Summary

Upgrade FrameFinder from a single-file client-side page into a maintainable, installable static web app. Preserve its trace.moe batch recognition workflow and dark navy/lime identity while redesigning the interface around a responsive control dashboard. Persist complete sessions locally, improve recovery and accessibility, introduce focused automated tests, and document development, privacy, deployment, and offline behavior.

## Goals

- Make batch setup, progress, and results easier to scan and operate on desktop and mobile.
- Restore image batches, preferences, and completed results after a reload using browser-local storage.
- Make request pacing, cancellation, retries, errors, and cleanup predictable and testable.
- Keep deployment compatible with Vercel static hosting from a private Git repository, with no backend or required build pipeline.
- Make the app installable and allow the static app shell and saved sessions to be opened offline.
- Add documentation and repeatable verification without introducing a backend or required build pipeline.

## Non-goals

- Replacing trace.moe, proxying requests through a server, or guaranteeing the public API's availability or rate limits.
- Searching while offline.
- Syncing sessions between devices or uploading saved sessions to a FrameFinder server.
- Adding user accounts, analytics, or a bundling/build system.

## Product and visual direction

Use the selected **control dashboard** direction on both desktop and mobile. Retain the dark navy foundation and lime accent, refining contrast, typography hierarchy, spacing, and focus states instead of changing the brand palette.

### Desktop

- Present a compact setup/control panel beside the main results workspace at wide widths.
- Keep add images, search/stop, key batch status, and common preferences immediately discoverable.
- Keep advanced API pacing, concurrency, compression, and NSFW controls grouped and visually secondary.
- Show results in a responsive grid/list that preserves screenshot identity, best match, confidence, timestamps, and access to alternatives.
- Keep batch-wide copy and export actions near the results heading.

### Mobile

- Collapse setup controls into a compact panel with a prominent add-images action and expandable settings.
- Keep primary search/stop actions and progress status visible without forcing users to scan a desktop-style sidebar.
- Use touch-sized controls and a responsive result-card layout that remains legible on narrow screens. The gallery gets a mobile-specific two-column card treatment with readable titles and metadata, rather than shrinking desktop list cards.
- Preserve the dashboard's quick status and result actions while prioritizing the upload-to-review task flow.

### Settings controls

- Replace every native select/dropdown with accessible, visibly selected controls.
- Use segmented native radio groups for discrete choices: candidate count, scene-vs-unique mode, result preference, and result layout.
- Use labeled range inputs with live value outputs for concurrency, request spacing, upload target, maximum image dimension, and adult threshold. The adult-threshold range is disabled when a separate “No threshold” toggle is active.
- Keep the safe request-spacing default explicit, show the current value and rate-limit caution near the control, and preserve all current supported setting values.

### Results focus and detail pages

- Add a results-focus toggle that hides the setup panel and lets results occupy the full page width. Provide an obvious return-to-setup action in focus mode. This is an in-page layout mode, not the browser Fullscreen API.
- Support four result layouts: Detailed list, Mobile-first gallery, Compact rows, and Poster cards. All layouts must expose the same title, match confidence, episode/time, retry/remove, and candidate access.
- Make every screenshot result open a dedicated detail view with a larger screenshot, the full candidate list, copy-title actions, and previous/next result navigation.
- Represent detail navigation with a hash route such as `#result/<item-id>` so it works on static Vercel hosting without rewrite rules. Browser back/forward and refresh must restore the detail view after IndexedDB session restoration.
- Detail routes use the local session. If an ID is missing or the item is not in the browser's IndexedDB, show a recoverable message with a return-to-results action; do not imply that local screenshot URLs are shareable across devices.

### Shared interaction requirements

- Support file picker selection, multi-select, drag/drop, and pasting supported image data from the clipboard where the browser supports it; ordinary text paste must remain untouched.
- Provide per-image removal, clear-session, retry, copy, and CSV export actions.
- Ensure settings radios/sliders, results-focus toggle, layout controls, and detail navigation work with keyboard, screen readers, touch, and browser history.
- Explain that originals remain in browser storage until a search is initiated; optimized image payloads are sent to trace.moe when searched.
- Use semantic controls, keyboard-operable interactions, visible focus, accessible labels, and concise live announcements for batch state changes.

## Static architecture

Use native HTML, CSS, and JavaScript ES modules with no compile step. Split responsibilities into focused source files, for example:

- `index.html`: semantic app shell and install metadata links.
- `styles.css`: responsive layout, components, and visual system.
- `src/app.js`: DOM wiring and application orchestration.
- `src/search/`: trace.moe request client, admission gate, cooldown/retry policy, and response normalization.
- `src/images/`: validation, hashing/deduplication, object URL lifecycle, and image compression.
- `src/storage/`: versioned IndexedDB persistence and recovery.
- `src/results/`: hash-based result detail routing and focus/layout state in addition to rendering, title ordering, copy, and CSV export.
- `manifest.webmanifest`, local icon assets, and `sw.js`: PWA metadata, icons, and offline app shell.
- `tests/`: unit-level tests for isolated logic and storage behaviors.

Module boundaries should be dependency-light and allow search scheduling, normalization, image handling, and storage to be tested without the full UI. Do not introduce a framework or a bundler unless a demonstrated limitation requires it.

## Session persistence and recovery

Use IndexedDB as the source of truth for a versioned local session. Persist:

- Original image Blob for each selected image, plus a stable item ID and filename/type/size metadata.
- Search state, normalized match data, per-item user-visible status, and retry eligibility.
- User preferences for presentation, candidate count, match ordering, and request/image settings.

Do not persist ephemeral object URLs, `AbortController` instances, timers, or active network operations. Recreate object URLs from stored Blobs on restore and revoke them when items are removed, the session is cleared, or the page is closed.

On reload, restore the session and preferences. Any item recorded as in-flight must be changed to an `interrupted`/retryable state because an HTTP request cannot be resumed reliably. Preserve completed results. Handle IndexedDB unavailability, open/upgrade failures, and quota errors with clear status; continue the current page session in memory if persistence fails. Never silently discard user-selected files. Provide individual deletion and a clear-session control that removes persisted records and releases preview URLs.

## Search and error handling

- Preserve serialized request admission and shared cooldown behavior across concurrent workers.
- Keep API spacing and concurrency user-configurable, with conservative defaults and clear rate-limit guidance.
- Stop must abort active requests, wake waiters, prevent new dispatches, and leave unstarted/active items in a recoverable state.
- Retry transient network failures, timeouts, HTTP 429, and server errors with bounded attempts, jitter, and server-provided `Retry-After` when valid. Do not retry ordinary client errors automatically.
- Ensure every item reaches a stable state even when image decoding, compression, hashing, storage, or API processing fails.
- Render all user-controlled text safely; validate external preview URLs. Escape CSV fields and neutralize spreadsheet formula prefixes in exported user-controlled strings.

## PWA and Vercel behavior

- Add a valid web app manifest with app name/short name, standalone display, theme/background colors, and local icons in the required sizes.
- Register a service worker using URLs relative to the deployed app location and scope it to the app directory. Vercel's normal root deployment is the primary target; relative URLs should also keep local previews and future path changes from relying on a hard-coded origin.
- Precache the static application shell and version local caches so an installed app opens offline and updates can replace stale assets cleanly.
- Do not cache trace.moe search POST requests or treat cached API data as current. Search remains online-only; communicate offline state and disable/clearly explain unavailable search actions.
- Keep session data in IndexedDB, independent from service-worker cache lifecycle. Cache cleanup must not delete user sessions.
- Document HTTPS requirement for service workers/PWA installability, connecting the private Git repository to Vercel, choosing the static/Other preset with no build command and `.` as the output directory, deployment previews, and browser limitations.

## Testing and verification

Use Bun's test runner for focused automated tests, without adding a build step. Cover at minimum:

- Request gate serialization, spacing, shared cooldown extension, cancellation while waiting, and bounded retries.
- Response normalization, adult metadata handling, unique-title ordering, and malformed/empty API payloads.
- Duplicate-image detection, safe image preparation failure states, and object URL cleanup paths.
- IndexedDB session save/restore, schema upgrade behavior, interrupted-job recovery, clear/remove operations, unavailable storage, and quota failure behavior.
- CSV quoting and spreadsheet-formula neutralization.
- Settings value mapping, result layout/focus state, and hash route parsing/restoration including missing item IDs.

Add a browser/manual verification checklist for desktop and mobile widths, keyboard operation, screen-reader status announcements, every settings input, all four result layouts, results-focus entry/exit, detail route open/back/forward/reload/previous/next/missing-ID behavior, file selection and removal, search/stop/retry, reload restoration, PWA install metadata, offline shell loading, online API availability, and Vercel production/preview deployments. Tests should verify behavior at module boundaries rather than mirror implementation details.

## Documentation

Add a README covering:

- Project purpose and static architecture.
- Local development and the Bun test command.
- Vercel deployment from the private repository, static output settings, deployment previews, and PWA considerations.
- Browser storage, session restore/clear behavior, quota limitations, and offline behavior.
- Privacy/data flow: images are stored locally and optimized image payloads are sent to trace.moe only when a search is initiated; API terms/rate limits apply.
- Known browser/API limitations and a practical manual verification checklist.

## Acceptance criteria

1. The project remains statically deployable on Vercel from the private repository without a backend or required build step.
2. Desktop and mobile use the approved dashboard direction while retaining the existing palette and all core search/export workflows.
3. Reload restores persisted files, preferences, and completed matches; interrupted searches are clearly retryable.
4. Storage failures are visible and do not silently erase the in-memory batch.
5. Item removal and clear-session release object URLs and delete the corresponding IndexedDB data.
6. Search pacing, cancellation, retries, and response/error paths have focused automated coverage.
7. The PWA manifest and service worker support installability and offline app-shell launch on Vercel production and preview origins, without caching search POST requests.
8. README documentation describes deployment, testing, privacy, storage, and offline constraints.
9. Manual accessibility and responsive checks pass for keyboard interaction and narrow-screen layouts.
10. Pasting a supported clipboard image adds it through the same dedupe, persistence, and result workflow as file selection; text paste is not intercepted.
11. No settings use dropdowns; discrete settings use selected segmented radios and numeric settings use labeled range controls with visible values.
12. All four result layouts work at desktop and mobile widths; mobile gallery remains readable without horizontal scrolling.
13. Results-focus mode expands the result workspace and can be exited using an in-page action.
14. Each result has a dedicated hash-addressable detail view that restores through refresh/history within the same local browser session and handles missing IDs gracefully.

## Decisions captured

- Workspace direction: **B, control dashboard**, on desktop and mobile.
- Visual style: preserve and refine dark navy and lime.
- Persistence: full session, including image Blobs, through IndexedDB.
- Deployment: static Vercel connected to the private repository; no backend and no required build step.
- PWA: installable, offline app shell; searches require connectivity to trace.moe.
- Test runner: Bun, matching the available development environment.
- Input model: segmented radios for discrete settings and range/toggle controls for numeric settings.
- Results: four responsive layouts, full-width focus mode, and per-item hash-routed detail views using locally stored session records.
