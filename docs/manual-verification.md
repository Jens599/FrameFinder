# Manual verification checklist

Run these checks in a current desktop browser and at least one mobile browser/device. Use real HTTPS Vercel deployments for service-worker and install checks; localhost can be used for local development. Record browser, OS, deployment URL, and any failures with the verification results.

## Accessibility

- [ ] Complete the core flow using only the keyboard: reach file picker, search/stop/clear, settings, result actions, and remove/retry controls.
- [ ] Confirm the first Tab reveals “Skip to main content” on Home and Dashboard, and that activating it moves focus to the page heading.
- [ ] Confirm focus is visible, follows a sensible order, and is not trapped; native details/settings can be opened and closed by keyboard.
- [ ] Check headings, landmarks, labels, button names, image alternatives, and form-control associations using a screen reader.
- [ ] Confirm connection, storage, search, and batch-status changes are announced clearly without excessive progress announcements.
- [ ] Check text contrast and browser zoom/reflow at 200% magnification; respect reduced-motion preferences.

## Desktop and mobile layout

- [ ] At desktop width, confirm setup and results remain readable together and controls do not overlap or clip.
- [ ] At narrow mobile width and in portrait/landscape, confirm the layout stacks cleanly, text remains legible, and no horizontal scrolling is needed.
- [ ] Confirm touch targets are comfortable and upload, settings, progress, results, and actions remain usable on a touch screen.
- [ ] Open the Settings dialog; verify candidate count, candidate mode, result preference, result layout, concurrency, request spacing, adult threshold, upload target, and max-dimension controls all work and persist after reload.
- [ ] Verify that the “No adult threshold” switch disables/restores the selected threshold and result sorting/filtering responds to settings.
- [ ] Switch through Frame list, Gallery, Compact, and Poster layouts; confirm metadata and actions remain available at desktop and narrow mobile widths.
- [ ] Enter Focus results mode and exit using its visible control; verify the queue hides and results expand.
- [ ] Open a frame detail; use previous/next and browser back/forward. Refresh a `#result/<id>` detail URL and confirm restoration; verify navigation boundaries disable correctly.
- [ ] On a clean browser profile, confirm Home appears first, “Open FrameFinder” enters the Dashboard, and subsequent visits open the Dashboard. Use “About” to intentionally revisit Home.
- [ ] Verify the file picker and drag/drop where supported; test valid JPEG, PNG, and WebP files plus unsupported files.
- [ ] Copy a JPEG, PNG, or WebP image and paste into the app; confirm it is added and deduplicated normally. Paste ordinary text and confirm the browser handles it without interruption.

## Session and CRUD lifecycle

- [ ] Add multiple images; confirm previews and counts, and verify duplicate selection behavior.
- [ ] Remove one image and confirm its result/session data and preview are gone while other items remain.
- [ ] Reload and verify selected images, preferences, and completed results restore from IndexedDB.
- [ ] Start a batch, stop it, and confirm active/unstarted work is left in a recoverable state; retry a stopped or failed item.
- [ ] Reload during an active search and confirm the interrupted item is marked retryable rather than presented as a resumed request.
- [ ] Clear the session and confirm all items/results are removed; reload to confirm the session remains cleared.
- [ ] Where practical, simulate IndexedDB unavailability or quota/write failure; confirm a visible warning and that the in-memory session remains usable in the open page.

## trace.moe API

- [ ] With network available, search a small batch and verify matches, titles, timestamps, alternatives, and status updates render correctly.
- [ ] Verify stop/cancel and retry behavior. Confirm requests are paced and an API rate-limit response surfaces a useful wait/retry message rather than losing the batch.
- [ ] Check offline/network failure messaging and confirm searching is unavailable without connectivity.
- [ ] Confirm no search request is made merely by selecting an image; search sends the optimized image only after the user starts a search.
- [ ] Confirm API results are not treated as available/current while offline; remember trace.moe controls its own limits and availability.

## PWA and offline behavior

- [ ] On an HTTPS deployment, confirm the manifest loads, icons resolve, and the service worker installs/controls the app without console errors.
- [ ] Check browser install/add-to-home-screen support where available, launch in standalone mode, and verify the app scope and icon.
- [ ] Visit Home and Dashboard online so the service worker is installed; then go offline and cold-open/reload both routes. Confirm cached Next static chunks load and the saved session appears if browser storage is available.
- [ ] While offline, confirm search clearly requires a connection; restore connectivity and verify search can proceed.
- [ ] Deploy an update and confirm a refreshed deployment loads current route assets without deleting IndexedDB session data. Verify old cache versions are removed.

## Vercel preview and production

- [ ] Before cutover, preserve the current static production project. For the Next.js preview, use Vercel's Next.js framework detection/default output settings and verify the repository root.
- [ ] Push a test change to a non-production branch and confirm its Next.js Preview Deployment serves the app over HTTPS.
- [ ] Verify `/`, `/dashboard`, Next static chunks, manifest, icons, and service worker load at correct paths; test first-visit routing and offline shell on the preview origin.
- [ ] Push/merge to the configured production branch and confirm Vercel updates the Production Deployment. Repeat asset-path and basic smoke checks there.
- [ ] Confirm production and preview origins each have a functioning service-worker scope and do not share browser-origin storage unexpectedly.
