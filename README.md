# FrameFinder

FrameFinder is a browser-based anime scene search desk. Select, drop, or paste screenshots, search them through trace.moe, and review candidate titles, episodes, timestamps, and similarity scores. The Next.js migration is underway on `feat/nextjs-migration`; the original static implementation remains available in `index.html` and `src/` while routes and behavior are moved. The Next.js app uses React, TypeScript, Tailwind CSS, and shadcn/ui, with image processing and session storage remaining in the browser.

## Run locally

Install [Bun](https://bun.sh/), then run the Next.js app:

```sh
bun install
bun run dev
```

Run tests and TypeScript checks:

```sh
bun test
bun run typecheck
```

Run the Chromium end-to-end checks (after installing the browser once with `bunx playwright install chromium`):

```sh
bun run test:e2e
```

To inspect the legacy static app during migration, use `bunx serve .` and open its printed URL. Do not open `index.html` as a `file:` URL.

## Deploy to Vercel

The Vercel project is connected to the owner's **private GitHub repository** and deploys changes pushed to its production branch. The production site is [framefinder-kappa.vercel.app](https://framefinder-kappa.vercel.app/); the GitHub repository homepage points to the same URL. Production remains on the existing static deployment until the Next.js migration is verified and intentionally cut over.

The current production project is configured as a static site:

- Framework preset: **Other** (static)
- Build command: leave empty / **No Build Command**
- Output directory: `.`
- Root directory: `.`
The migration branch includes a `vercel.json` Next.js framework override so its Preview deployments use Next.js without changing the project's global static settings. **Do not merge this PR until the migration is approved for production cutover**: the override will also apply after merge. Preserve the existing production domain to retain access to origin-scoped IndexedDB data.

Vercel creates a **Preview Deployment** for pushes to non-production branches and pull requests, and updates the **Production Deployment** when changes are pushed or merged to the configured production branch (commonly `main`). Each deployment has its own HTTPS URL. Check the deployment's Vercel settings if branch mappings have been customized.

Service workers and installable PWAs require a secure context: production and preview Vercel URLs use HTTPS. Localhost is also treated as secure by browsers for development. The Next.js app now has a root-scoped manifest and service worker that precaches the Home/Dashboard routes and their Next static assets. Validate cold offline launch and updated-deployment behavior in a real browser before production cutover.

## Privacy and data flow

- Selected original images, preferences, and search results are saved in **IndexedDB in the current browser profile on this device**. They are not uploaded to a FrameFinder server or synchronized to another device.
- When a search is started, FrameFinder prepares an optimized image payload and sends it directly from the browser to the trace.moe API (`api.trace.moe`) to identify the scene. Do not search images you do not want to send to that third-party service. Consult trace.moe's current privacy information and terms for its handling of requests.
- Search requires internet access. FrameFinder does not proxy requests through its hosting provider, cache search POST requests, or promise trace.moe availability.
- Clearing the session removes saved session records and previews from this browser. Clearing browser site data or uninstalling/resetting the browser can also remove IndexedDB data.

## Storage and offline use

IndexedDB persistence is subject to browser-specific storage quotas, eviction policies, private-browsing restrictions, and available device space. Large image batches can exceed the available quota. When storage is unavailable or a write fails, the app reports the problem and can retain the current session in memory for the open page, but that session may not survive a reload. Remove images or clear the session to release stored space.

The legacy static app and the Next.js app both include service-worker app-shell caching. Saved sessions can be viewed offline when IndexedDB and the app shell are available; searching and trace.moe requests always require a network connection. Cached app files are not a backup of session data, and browser storage can be removed by the user or browser.

trace.moe is a public external API with usage limits and availability controlled by its maintainers. FrameFinder spaces requests and responds to rate-limit errors, but no fixed request allowance or uptime is guaranteed. Large batches or multiple users can encounter HTTP 429 responses; wait for the indicated cooldown and retry later. Similarity results are estimates, not guaranteed identifications.

## Verification

See [the manual verification checklist](docs/manual-verification.md) for accessibility, desktop/mobile, session lifecycle, API, offline/PWA, and Vercel deployment checks.
