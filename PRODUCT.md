# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Anime viewers who have a screenshot or frame and want to identify its series, episode, or moment.

## Product Purpose

FrameFinder is a browser-based anime scene search desk. It helps viewers identify anime scenes from images and review candidate titles, episodes, timestamps, and similarity scores.

## Positioning

FrameFinder is a local-first search desk: images, preferences, and session results stay in browser storage rather than being uploaded to a FrameFinder server or synchronized across devices. Search images are sent directly from the browser to trace.moe.

## Operating Context

Users select, drop, or paste screenshots, search one or more images, and review candidate matches and saved sessions. Saved sessions may be viewable offline when browser storage and the cached app shell are available; searching requires an internet connection.

## Capabilities and Constraints

- Image processing and session storage happen in the browser, using IndexedDB where available.
- Search requests go directly to the external `api.trace.moe` service; FrameFinder does not proxy or cache search requests.
- Browser storage is subject to quotas, eviction, private-browsing restrictions, and device space. A failed write may leave a session only in memory until the page closes or reloads.
- trace.moe availability and usage limits are controlled by its maintainers. Rate limits can affect large batches or multiple users; no fixed allowance or uptime is guaranteed.
- Similarity scores are estimates, not guaranteed identifications.
- The Next.js migration is underway. The static implementation remains available during migration; production remains on the static deployment until the migration is verified and intentionally cut over.
- Preserve the existing production domain during cutover to retain access to origin-scoped IndexedDB data.

## Evidence on Hand

- Product workflows and operational constraints: `README.md`.
- Manual verification checklist: `docs/manual-verification.md`.
- Existing static implementation: `index.html` and `src/`.
- Next.js implementation: `app/`.
- Do not invent testimonials, customer claims, benchmarks, or guaranteed identification or service-availability claims.

## Product Principles

- Keep image handling and session data local to the user's browser; make the third-party search handoff clear.
- Make the path from screenshot to useful candidate results direct.
- Treat matches as evidence to review, not certain answers.
- Be candid about internet, browser-storage, and third-party service limitations.
- Preserve saved work and existing origin-scoped data across the migration and deployment cutover.
