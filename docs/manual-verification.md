# Manual verification checklist

Run these checks in a current desktop browser and at least one mobile browser/device. Use real HTTPS Vercel deployments for service-worker and install checks; localhost can be used for local development. Record browser, OS, deployment URL, and any failures with the verification results.

## Accessibility

- [ ] Complete the core flow using only the keyboard: reach file picker, search/stop/clear, settings, result actions, and remove/retry controls.
- [ ] Confirm focus is visible, follows a sensible order, and is not trapped; native details/settings can be opened and closed by keyboard.
- [ ] Check headings, landmarks, labels, button names, image alternatives, and form-control associations using a screen reader.
- [ ] Confirm connection, storage, search, and batch-status changes are announced clearly without excessive progress announcements.
- [ ] Check text contrast and browser zoom/reflow at 200% magnification; respect reduced-motion preferences.

## Desktop and mobile layout

- [ ] At desktop width, confirm setup and results remain readable together and controls do not overlap or clip.
- [ ] At narrow mobile width and in portrait/landscape, confirm the layout stacks cleanly, text remains legible, and no horizontal scrolling is needed.
- [ ] Confirm touch targets are comfortable and upload, settings, progress, results, and actions remain usable on a touch screen.
- [ ] Confirm no setting uses a dropdown; radio segments retain selection, ranges update their value labels, and the “No adult threshold” toggle disables/restores the chosen threshold.
- [ ] Switch through Detailed list, Mobile-first gallery, Compact rows, and Poster cards; confirm metadata and actions remain available. At 390px verify gallery shows two readable columns without horizontal scrolling.
- [ ] Enter results-focus mode and exit using its visible control; verify setup hides and the results workspace expands.
- [ ] Open a screenshot result, inspect its full candidate details, then use previous/next and back/forward; refresh the detail hash and confirm restoration. Verify boundary navigation disables and a removed/missing ID offers return to results.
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
- [ ] Load the app once, then go offline and reload/open it. Confirm the static shell is available and the saved session appears if browser storage is available.
- [ ] While offline, confirm search clearly requires a connection; restore connectivity and verify search can proceed.
- [ ] Deploy an update and confirm a refreshed deployment loads current assets without deleting IndexedDB session data.

## Vercel preview and production

- [ ] Confirm the existing private GitHub repository connection in Vercel and verify settings: **Other** preset, no build command, and `.` output directory/root.
- [ ] Push a test change to a non-production branch and confirm its Preview Deployment builds without a build step and serves the app over HTTPS.
- [ ] Verify preview `index.html`, CSS, manifest, icons, JavaScript modules, and service worker all load at correct paths; test PWA registration and offline shell on the preview origin.
- [ ] Push/merge to the configured production branch and confirm Vercel updates the Production Deployment. Repeat asset-path and basic smoke checks there.
- [ ] Confirm production and preview origins each have a functioning service-worker scope and do not share browser-origin storage unexpectedly.
