# FrameFinder Reliability, PWA, and Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn FrameFinder into a responsive, testable, installable static app that restores full sessions locally and deploys from the private repository to Vercel.

**Architecture:** Use native HTML/CSS/ES modules, separating search scheduling, image handling, IndexedDB persistence, results, and UI orchestration. Persist image Blobs and result state locally, keep the service worker limited to versioned static app-shell assets, and call trace.moe directly from the browser.

**Tech Stack:** HTML, CSS, browser JavaScript ES modules, IndexedDB, Service Worker API, Web App Manifest, Bun test runner, `fake-indexeddb` as a development-only test dependency.

## Global Constraints

- Keep deployment compatible with Vercel static hosting from the private repository, with no backend or required build pipeline.
- Use native HTML, CSS, and JavaScript ES modules with no compile step.
- Do not introduce a framework or bundler unless a demonstrated limitation requires one.
- Keep session data in IndexedDB, independent from service-worker cache lifecycle.
- Do not cache trace.moe search POST requests; searching remains online-only.
- Preserve the dark navy foundation and lime accent while refining contrast, typography hierarchy, spacing, and focus states.
- Preserve the existing trace.moe batch recognition, retries, stop, copy, and CSV workflows.
- Store original image Blobs locally and send optimized payloads to trace.moe only when a search is initiated.
- Treat any in-flight search restored after reload as interrupted and retryable; do not imply HTTP operations resume.
- Surface storage unavailability and quota errors; do not silently discard the in-memory session.

---

## File map

- `index.html` — semantic application shell, manifest/theme metadata, and module entry point.
- `styles.css` — dashboard, responsive breakpoints, accessible focus states, and result layouts.
- `src/app.js` — DOM event wiring, view state, restore/initialization, and orchestration.
- `src/search/normalize.js` — API response parsing, title/adult metadata normalization, ordering, and CSV-safe value handling.
- `src/search/scheduler.js` — request admission gate, spacing, shared cooldown, cancellation, bounded retry/backoff helpers.
- `src/search/client.js` — trace.moe fetch lifecycle and normalized success/error outcomes.
- `src/images/files.js` — accepted MIME validation, fingerprints/deduplication, object URL ownership, and cleanup.
- `src/images/compress.js` — bounded image decode and compression for upload.
- `src/storage/session-store.js` — versioned IndexedDB schema and session CRUD/preferences.
- `src/results/export.js` — clipboard data and safe CSV serialization/download.
- `src/results/navigation.js` — hash route parsing/generation and adjacent result navigation.
- `manifest.webmanifest`, `sw.js`, `icons/` — install metadata, relative-scope app-shell caching, and local icons.
- `tests/` — Bun tests for pure modules and storage/search behaviors.
- `package.json`, `bun.lock` — development test command and test-only IndexedDB shim dependency; no application build scripts.
- `README.md` — local development, tests, private-repository Vercel deployment, PWA, privacy, persistence, and offline usage.

## Shared interfaces

Use stable item records in application state and IndexedDB:

```js
{
  id,                 // stable string ID
  file,               // File in memory; persisted as `blob`
  blob,               // original Blob in IndexedDB
  name, type, size,   // original file metadata
  state,              // ready | searching | done | error | stopped | interrupted
  matches,            // normalized API matches
  message,            // user-visible status
  hash                // exact SHA-256 fingerprint when available
}
```

Search module contract:

```js
createScheduler({ spacingMs, fetchImpl, now, random })
  -> { search(blob, { signal }), stop(), setSpacing(ms) }
normalizeResponse(payload) -> { matches } | throws Error
searchImage(blob, { scheduler, signal, compress, endpoint }) -> { matches, uploadBytes }
```

Storage module contract:

```js
createSessionStore({ indexedDBImpl = globalThis.indexedDB })
  -> { load(), saveItem(item), deleteItem(id), savePreferences(values), clear(), close() }
```

`load()` returns `{ items, preferences, interruptedIds }`. Store transactions should be awaited before reporting durable success; callers catch quota/unavailable errors and continue in memory with a persistent visible warning.

Result navigation contract:

```js
parseResultHash(hash) -> itemId | null
resultHash(itemId) -> `#result/${encodeURIComponent(itemId)}`
adjacentResultId(items, currentId, direction) -> itemId | null
```

---

### Task 1: Establish native-module and Bun test foundations

**Files:**
- Create: `package.json`
- Create: `tests/smoke.test.js`
- Modify: `index.html`
- Create: `styles.css`
- Create: `src/app.js`
- Test: `tests/smoke.test.js`

- [ ] Add only development test dependencies and a Bun test script:

```json
{
  "name": "framefinder",
  "private": true,
  "type": "module",
  "scripts": { "test": "bun test" },
  "devDependencies": { "fake-indexeddb": "^6.0.0" }
}
```

- [ ] Install and lock the development dependency with `bun install`.
- [ ] Add a smoke test asserting the DOM entry point's expected module contract (export an `initializeApp` function from `src/app.js`) and verify it with `bun test tests/smoke.test.js`.
- [ ] Replace inline CSS/JavaScript in `index.html` with a stylesheet link and `<script type="module" src="./src/app.js"></script>`; retain all required control IDs/semantic landmarks during migration.
- [ ] Create the `initializeApp({ documentRef, windowRef })` entry point and invoke it from the browser entry module only when `document` exists.
- [ ] Run `bun test` and serve the project with `bunx serve .`; verify that `index.html`, CSS, manifest, service worker, and imported ES modules load with correct MIME types.

### Task 2: Extract and test image and result normalization utilities

**Files:**
- Create: `src/images/files.js`
- Create: `src/images/compress.js`
- Create: `src/search/normalize.js`
- Create: `src/results/export.js`
- Create: `tests/images.test.js`
- Create: `tests/normalize.test.js`
- Create: `tests/export.test.js`

- [ ] Write normalization tests for English/romaji/native title fallback, numeric/object AniList IDs, unknown adult metadata, invalid similarity clamping, empty results, and results without usable titles.
- [ ] Implement `normalizeResponse(payload)` to reject malformed/no-match payloads and return normalized match records with safe HTTPS-only preview URLs and stable API ranks.
- [ ] Write tests for unique-title ordering, adult-prioritized ordering with similarity tie-break, and ordinary similarity order.
- [ ] Implement pure `orderMatches(matches, { mode, unique, adultThreshold })`; do not read DOM state in this module.
- [ ] Write file helper tests for MIME filtering, duplicate exact-byte detection, same-size different-byte files, and SHA-256 fallback behavior.
- [ ] Write clipboard extraction tests for supported image items, unsupported clipboard file types, and text-only clipboard data.
- [ ] Implement `imagesFromClipboard(clipboardData)` to return only accepted image Files without preventing ordinary text paste.
- [ ] Implement file validation/fingerprinting with exact-byte fallback comparisons; avoid a weak length-only duplicate key.
- [ ] Write CSV tests for quote/comma/newline escaping and values beginning with `=`, `+`, `-`, or `@`.
- [ ] Implement CSV serialization that quotes all cells and prefixes potentially formula-evaluated untrusted text with a single quote before CSV quoting.
- [ ] Run `bun test tests/images.test.js tests/normalize.test.js tests/export.test.js`.

### Task 3: Extract scheduler and API client with lifecycle tests

**Files:**
- Create: `src/search/scheduler.js`
- Create: `src/search/client.js`
- Create: `tests/scheduler.test.js`
- Create: `tests/client.test.js`

- [ ] Write scheduler tests using injected clock, random source, and fetch stub for serialized starts, minimum spacing, shared 429 cooldown, `Retry-After` seconds/date parsing, jittered bounded retry, cancel while waiting, and stop preventing later dispatches.
- [ ] Implement `createScheduler({ spacingMs, fetchImpl, now, random })` with an admission gate shared by workers, cooldown state, abortable waits, retry-after parsing, and bounded retry policy.
- [ ] Write client tests for 2xx JSON normalization, 429, 5xx, ordinary 4xx, malformed JSON, network rejection, and timeout outcomes.
- [ ] Implement `searchImage(blob, { scheduler, signal, compress, endpoint })`; keep compression and fetch injectable, and return `{ matches, uploadBytes }` on success.
- [ ] Ensure timeout timers/controllers are cleared in `finally`; ensure stopped requests do not become automatic retries.
- [ ] Run `bun test tests/scheduler.test.js tests/client.test.js`.

### Task 4: Implement versioned IndexedDB session storage

**Files:**
- Create: `src/storage/session-store.js`
- Create: `tests/storage.test.js`
- Modify: `package.json`
- Modify: `bun.lock`

- [ ] Configure `fake-indexeddb/auto` in the storage test setup and write tests for initial save/load of image Blob, preferences, matches and statuses; item removal; clear; schema upgrade; in-flight-to-interrupted recovery; unavailable IndexedDB; and quota/transaction rejection.
- [ ] Implement database `framefinder` version 1 with an `items` object store keyed by `id` and a `preferences` store keyed by preference key.
- [ ] Implement `createSessionStore({ indexedDBImpl })` with `load`, `saveItem`, `deleteItem`, `savePreferences`, `clear`, and `close`; persist the original Blob and metadata, never object URLs or controller state.
- [ ] During load, change `searching` records to `interrupted` and return their IDs while preserving `done` matches.
- [ ] Make all writes transaction-aware and reject on quota/open/transaction errors so UI can announce persistence failure without losing its in-memory copy.
- [ ] Run `bun test tests/storage.test.js`.

### Task 5: Build the dashboard UI and wire full session lifecycle

**Files:**
- Modify: `index.html`
- Modify: `styles.css`
- Modify: `src/app.js`
- Modify: `src/results/export.js`
- Create: `tests/app-state.test.js`
- Create: `src/results/navigation.js`
- Create: `tests/navigation.test.js`
- Create: `tests/settings.test.js`

- [ ] Replace all `<select>` controls with accessible native radio groups rendered as segmented controls for candidate count, candidate mode, result preference, and four result layouts. Keep selected state visually obvious and persist the checked value.
- [ ] Replace numeric setting dropdowns with labeled native range controls and live `<output>` values: parallel workers 1–4 step 1; request spacing 2500–10000 ms step 2500; upload target stops 512 KB, 1 MB, 2 MB, 4 MB; max dimension 960–1600 px step 320; adult threshold 80–90% step 5% plus a “No threshold” checkbox that disables the range while preserving its selected value.
- [ ] Add semantic dashboard markup: desktop setup panel and results workspace; compact mobile setup panel; upload picker/drop target with paste hint; batch action/status area; expandable settings; result list, mobile gallery, compact rows, and poster cards; storage/offline/live status; results-focus toggle; clear-session confirmation; per-item remove/retry controls.
- [ ] Build a dedicated detail view for each screenshot result. Clicking a card navigates to `#result/<encoded-id>`, showing a large local screenshot, all candidates, per-title copy, and previous/next item links; the view provides a back-to-results action.
- [ ] Synchronize hash navigation with `hashchange` and browser history. Restore the item after IndexedDB completes on refresh; display an actionable missing-item state when the ID is unknown or the local session has been cleared.
- [ ] Add a results-focus toggle that hides setup and expands results to full content width without entering browser Fullscreen mode; offer a visible exit/return-to-setup control.
- [ ] Implement CSS responsive states: wide two-column dashboard; at mobile breakpoint stack into one column; implement a mobile-specific readable two-column gallery and single-column detail view; preserve minimum 44px touch targets; keep advanced options collapsible; support reduced motion and visible focus.
- [ ] Implement app state initialization: load IndexedDB before first render; restore preferences; recreate object URLs from stored Blobs; mark restored `interrupted` records retryable; render a storage warning if load fails.
- [ ] Implement add/remove/clear operations for picker, drop, and clipboard images: validate and dedupe; create object URLs; persist records; revoke URLs on remove, clear, and `pagehide`; retain current in-memory session when persistence writes fail.
- [ ] Wire search workers to `searchImage`; persist each state/result transition; make stop abort active requests and leave active/unstarted records in retryable stopped/interrupted states; prevent new selection while unsafe transitions are active.
- [ ] Keep controls operable by keyboard, use labels and `aria-live` status messages without announcing every progress tick, and provide text alternatives for screenshot previews.
- [ ] Implement accessible copy/export controls using `src/results/export.js`; copy visible titles and all returned titles; include all matches in CSV and sanitize user-controlled spreadsheet values.
- [ ] Implement the four result layouts without dropping result actions or metadata; use CSS classes on the results root and keep the selected layout in persisted preferences.
- [ ] Add app-state tests for restored item cleanup, remove/clear cleanup, storage failure retaining memory state, and interrupted search transition; add navigation tests for hash parsing, encoded IDs, missing IDs, and disabled previous/next boundaries; add control tests for radio persistence and range/output value mappings.
- [ ] Run `bun test` and manually verify picker/drop/paste, all settings controls, search/stop/retry, copy/CSV, each layout at desktop/mobile widths, focus mode, result detail, browser back/forward/refresh, removal, and clear flows.

### Task 6: Add Vercel-compatible PWA and offline shell

**Files:**
- Create: `manifest.webmanifest`
- Create: `sw.js`
- Create: `icons/icon-192.png`
- Create: `icons/icon-512.png`
- Modify: `index.html`
- Modify: `src/app.js`
- Create: `tests/pwa.test.js`

- [ ] Add manifest metadata with app name, short name, standalone display, colors, and relative local icon paths.
- [ ] Create valid 192px and 512px local PNG icons matching the refined FrameFinder brand; generate deterministic PNGs with a small Python standard-library script using `struct` and `zlib` so no image package or build dependency is required.
- [ ] Add manifest/theme links and register service worker using `new URL("./sw.js", import.meta.url)` and a scope derived from the app's current directory URL, not `/`.
- [ ] Implement versioned precache for `./`, `./index.html`, `./styles.css`, all imported `src/` modules including `src/results/navigation.js`, manifest, and local icons; use network-first navigation fallback limited to the app shell.
- [ ] Explicitly bypass non-GET requests and external origins; never cache `/search` POST calls or external trace.moe results as authoritative data.
- [ ] Communicate offline status and explain that stored sessions can be viewed offline but searching requires connectivity.
- [ ] Test service worker precache path construction for local and Vercel root deployments and assert search POST bypass behavior; manually test reload offline and update activation in a browser.
- [ ] Run `bun test` and verify manifest/service worker requests resolve on a Vercel deployment preview and production origin.

### Task 7: Document usage, deployment, privacy, and verification

**Files:**
- Create: `README.md`
- Create: `docs/manual-verification.md`
- Modify: `.gitignore`

- [ ] Document local static serving, `bun install`, `bun test`, connecting the private repository to Vercel, using the Other/static preset with no build command and `.` output directory, HTTPS/PWA install requirements, deployment previews, and browser support expectations.
- [ ] Document local IndexedDB persistence, image quota limits, session clear behavior, offline app shell versus online-only search, and exact trace.moe data flow.
- [ ] Add a manual checklist for desktop/mobile layout, keyboard and screen-reader behavior, file lifecycle, search/stop/retry, reload recovery, quota failure, installation, offline loading, and project-subpath deployment.
- [ ] Add `/.superpowers/` to `.gitignore` so local visual-companion session files are not accidentally published.
- [ ] Run `bun test`; serve locally and verify Vercel preview/production asset paths; complete the manual verification checklist and resolve any failures.

## Self-review against the approved design

- Dashboard direction and retained palette: Tasks 5 and 7.
- Static module architecture/no build: Tasks 1–5.
- Full IndexedDB session, restore/interrupted jobs, removal/clear, quota errors: Tasks 4–5.
- Search pacing, cooldown, cancellation, retries, payload parsing: Tasks 2–3 and 5.
- XSS-safe result output, preview URL validation, CSV spreadsheet safety: Tasks 2 and 5.
- PWA, offline app shell, no API POST cache, Vercel root/preview URLs: Task 6.
- Segmented controls/sliders, four result layouts, focus mode, hash-based result detail and history recovery: Task 5.
- Automated coverage and local/Vercel docs/manual browser accessibility validation: Tasks 1–7.
- No placeholder steps or inconsistent shared interfaces found.
