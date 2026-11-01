# FrameFinder

FrameFinder is a static, browser-based anime scene search desk. Select, drop, or paste screenshots, search them through trace.moe, and review candidate titles, episodes, timestamps, and similarity scores. Adjust preferences with segmented controls and sliders, choose among four responsive result layouts, or open a dedicated detail view for a frame. It uses native HTML, CSS, and JavaScript modules; there is no application build step or FrameFinder backend.

## Run locally

Install [Bun](https://bun.sh/) for the development test runner, then:

```sh
bun install
bun test
bunx serve .
```

Open the local URL printed by `bunx serve`. A local static server is needed for ES modules and service-worker behavior; opening `index.html` as a `file:` URL is not equivalent. The application itself has no runtime package-install requirement.

## Deploy to Vercel

The Vercel project is connected to the owner's **private GitHub repository** and deploys changes pushed to its production branch. The production site is [framefinder-kappa.vercel.app](https://framefinder-kappa.vercel.app/); the GitHub repository homepage points to the same URL.

If recreating the Vercel integration, choose **Add New → Project**, connect the GitHub account, and import the private FrameFinder repository. Confirm the production branch and configure the project as a static site:

- Framework preset: **Other** (static)
- Build command: leave empty / **No Build Command**
- Output directory: `.`
- Root directory: `.`
The repository root contains `index.html`; no generated output or environment variables are required. After setup, push to the configured production branch for a production deployment; pushes to other branches and pull requests create previews according to the Vercel project settings.

Vercel creates a **Preview Deployment** for pushes to non-production branches and pull requests, and updates the **Production Deployment** when changes are pushed or merged to the configured production branch (commonly `main`). Each deployment has its own HTTPS URL. Check the deployment's Vercel settings if branch mappings have been customized.

The app shell and manifest use relative paths, so deployment at the Vercel project root is the supported setup. Service workers and installable PWAs require a secure context: production and preview Vercel URLs use HTTPS. Localhost is also treated as secure by browsers for development. Browser installation UI and capabilities vary by browser and operating system.

## Privacy and data flow

- Selected original images, preferences, and search results are saved in **IndexedDB in the current browser profile on this device**. They are not uploaded to a FrameFinder server or synchronized to another device.
- When a search is started, FrameFinder prepares an optimized image payload and sends it directly from the browser to the trace.moe API (`api.trace.moe`) to identify the scene. Do not search images you do not want to send to that third-party service. Consult trace.moe's current privacy information and terms for its handling of requests.
- Search requires internet access. FrameFinder does not proxy requests through its hosting provider, cache search POST requests, or promise trace.moe availability.
- Clearing the session removes saved session records and previews from this browser. Clearing browser site data or uninstalling/resetting the browser can also remove IndexedDB data.

## Storage and offline use

IndexedDB persistence is subject to browser-specific storage quotas, eviction policies, private-browsing restrictions, and available device space. Large image batches can exceed the available quota. When storage is unavailable or a write fails, the app reports the problem and can retain the current session in memory for the open page, but that session may not survive a reload. Remove images or clear the session to release stored space.

The service worker caches the static app shell so a previously loaded/installed app can open while offline, and saved sessions can be viewed when IndexedDB remains available. Searching, retries, and other trace.moe requests require a network connection. Cached app files are not a backup of session data, and browser storage can be removed by the user or browser.

trace.moe is a public external API with usage limits and availability controlled by its maintainers. FrameFinder spaces requests and responds to rate-limit errors, but no fixed request allowance or uptime is guaranteed. Large batches or multiple users can encounter HTTP 429 responses; wait for the indicated cooldown and retry later. Similarity results are estimates, not guaranteed identifications.

## Verification

See [the manual verification checklist](docs/manual-verification.md) for accessibility, desktop/mobile, session lifecycle, API, offline/PWA, and Vercel deployment checks.
