# FrameFinder: Technical Overview and Next.js Migration Recommendations

**Status:** migration in progress on `feat/nextjs-migration`; production cutover has not happened.
**Migration principle:** preserve user-visible capabilities and data semantics, not the existing UI, visual design, layout, or source organization. Those are replaceable.

## Executive summary

FrameFinder is currently a static, browser-only anime-frame search app. It accepts image files, prepares them in the browser, submits searches directly to trace.moe, displays and exports matches, and persists a resumable session in IndexedDB. The current app uses native HTML/CSS/JavaScript modules and has no application backend or build step.

The recommended destination is a **Next.js App Router application with TypeScript**, deployed on Vercel. Keep image processing, session persistence, and trace.moe requests in the browser. Use React for the replaceable UI, but keep search and storage behavior in framework-independent modules where practical. This avoids moving private image payloads through a new server and reduces migration risk.

The product should have separate Home and Dashboard routes. Home is the first-visit welcome page; after a user chooses to open the app, later visits should go directly to the Dashboard. The dashboard remains the working application.

## Current migration status

- Added the Next.js App Router foundation, TypeScript, Tailwind CSS v4, and shadcn/ui (Base UI implementation), with Bun scripts for development, tests, type-checking, and production build.
- Added separate responsive Home and Dashboard routes. Home gates the welcome experience on the persistent first-visit preference; Dashboard marks the app as entered.
- Ported the Dashboard workflow to React while reusing the existing tested browser modules for validation/deduplication, image compression, request scheduling, search pipeline, trace.moe response normalization, IndexedDB, CSV serialization, and result hash navigation.
- Migrated queue/search statuses, cancellation/retry, settings, local session restore, copy/export, detail navigation, connection state, and responsive result views. Standard controls use shadcn/ui components where applicable; image drop and result presentation remain app-specific.
- Applied the Stitch design direction as a provisional Tailwind/shadcn implementation. The archive itself did not include the referenced sample image assets; the Home preview currently uses generated CSS placeholders.
- Added a Next-compatible root-scoped manifest and a versioned service worker that precaches Home/Dashboard, local icons, and referenced Next static chunks; it bypasses POST, external origins, and RSC requests. Offline browser behavior still needs manual verification.
- Added a branch-local `vercel.json` Next.js framework override to fix Preview deployment routing while leaving the existing project's global static settings unchanged. Merging the override will switch production deployments to Next.js, so keep the PR unmerged until cutover is approved.
- Existing `index.html` implementation, source modules, service worker, and static deployment are retained during the migration.
- **Not yet done:** manual visual/mobile/accessibility verification; real-browser HTTPS/offline/PWA verification; production build verification; final Stitch asset integration; Vercel preview confirmation after the framework override.
- Added Playwright/Chromium coverage for skip-link keyboard focus, first-visit/Home/About routing, image upload and IndexedDB restore/deduplication, settings persistence and clearing, result/hash restoration, mobile overflow, and mocked trace.moe result, failure/retry, and stop/retry workflows. A service-worker harness also verifies offline Dashboard fallback and bypass of API POSTs.
- No local production build has been run. Latest checks before the Vercel config change: `bun run typecheck` passed; `bun test` passed (**56 tests, 205 expectations across 15 files**); `bun run test:e2e` passed (**7 browser tests**).

## Current technical stack

| Concern | Current implementation |
|---|---|
| UI and runtime | Browser-native HTML, CSS, JavaScript ES modules |
| Application entry point | `src/app.js` |
| Image intake | File picker, drag/drop, clipboard paste; JPEG, PNG, WebP |
| Image preparation | Browser decode, Canvas resizing, JPEG compression in `src/images/compress.js` |
| Search | Direct browser POST requests to `https://api.trace.moe` |
| Search orchestration | Bounded preparation/search pipeline and cancellation in `src/search/pipeline.js` |
| Request policy | Spacing, retry handling, 429 cooldown, and abort in `src/search/scheduler.js` |
| Response handling | Validation and result normalization in `src/search/normalize.js` and `src/search/client.js` |
| Persistence | IndexedDB stores for `items` and `preferences` in `src/storage/session-store.js` |
| Results | DOM-based cards/details, hash navigation, copy and CSV export |
| Offline/installability | Web app manifest and service worker (`manifest.webmanifest`, `sw.js`, `src/pwa.js`) |
| Hosting | Static Vercel deployment from repository root |
| Tooling | Bun test runner; `fake-indexeddb` for storage tests |
| Build/type/lint checks | No build, lint, or type-check scripts currently configured |

### Current component boundaries

```mermaid
flowchart LR
  User --> UI["src/app.js<br/>state, events, rendering"]
  UI --> Files["src/images/files.js<br/>validation, dedupe"]
  UI --> Prep["src/images/compress.js<br/>browser image preparation"]
  UI --> Pipe["src/search/pipeline.js<br/>bounded work, cancellation"]
  Pipe --> Scheduler["src/search/scheduler.js<br/>spacing, retry, cooldown"]
  Scheduler --> Client["src/search/client.js"]
  Client --> API["trace.moe"]
  Client --> Normalize["src/search/normalize.js"]
  Normalize --> UI
  UI <--> DB["IndexedDB<br/>items and preferences"]
  UI --> Export["src/results/<br/>CSV and navigation"]
  SW["sw.js + src/pwa.js"] -. caches app shell .-> UI
```

## Functional contract to preserve

The following behaviors define the migration scope. Implementations and presentation can change as long as the corresponding user capability remains.

### Image intake and queue

- Add images from a file picker, drag and drop, or clipboard paste.
- Accept JPEG, PNG, and WebP; reject unsupported input with understandable feedback.
- Detect duplicate images and allow users to remove queued items.
- Create usable previews and manage their browser object URLs safely.

### Search lifecycle

- Prepare images locally before sending them; do not upload originals to a FrameFinder backend.
- Search through trace.moe and display title, episode, timestamp, similarity, and available preview information.
- Support multiple queued images with bounded concurrency and controlled request spacing.
- Communicate item-level progress and outcomes, including preparation, waiting, searching, completed, failed, interrupted, and stopped/retryable states as applicable.
- Preserve cancellation, retry behavior, HTTP/network error handling, bounded transient retries, and shared rate-limit cooldown behavior.
- Searching requires a network connection; explain rate limits and service availability honestly.

### Results and preferences

- Preserve result details/navigation, title copying, CSV export, and the meaningful settings currently available.
- Preserve user-selectable result presentation options if they remain useful in the replacement UI; the exact layouts and controls may be redesigned.
- Keep API-derived text safely rendered as text, validate external preview URLs, and retain CSV formula-injection defenses.

### Persistence, recovery, and privacy

- Persist queued images, results, and preferences locally in IndexedDB.
- Restore a session after reload and mark transient in-flight states as interrupted/retryable rather than falsely complete.
- Support item deletion and clearing the stored session.
- Explain that images are sent to trace.moe only when a search starts, and that local session data is browser-profile storage—not cloud sync or an encrypted vault.
- Surface storage failures; allow the current page to continue in memory when practical.

### PWA/offline behavior

- Keep the app shell installable/offline-capable if PWA support remains part of the product.
- Offline mode can open the app and show locally persisted sessions; it cannot search or retry API requests.
- Ensure every required route chunk and module needed for offline startup is actually available from the service-worker cache.

### Entry experience

- Keep Home and Dashboard separate.
- On a first visit, show Home. When the user chooses the primary “Open FrameFinder” action, persist that choice.
- On subsequent visits, open the Dashboard directly.
- Keep a Dashboard link back to Home/About.
- Treat this as a navigation preference, not a login/account feature. A local preference such as `localStorage` is sufficient; decide explicitly whether clearing browser site data resets it.

## Recommended Next.js target

### Stack

- **Next.js App Router** with React and TypeScript.
- **Tailwind CSS** for utility-first styling.
- **shadcn/ui** for accessible, customizable UI primitives; treat generated components as project-owned code and adapt them to the design rather than accepting a default template wholesale.
- **Component reuse rule:** prefer an existing shadcn/ui component (and compose its primitives) over creating a new control from scratch whenever it fits the interaction. Build custom UI only for app-specific behavior or visuals not covered by the catalog, such as the image dropzone, queue row, and anime result card.
- **Bun** for package management, scripts, and test execution to match the project environment.
- Keep application logic in plain TypeScript modules with injected browser/API dependencies where practical; React components should orchestrate and render rather than own retry/storage algorithms.
- **No React Query/TanStack Query initially:** trace.moe image searches are explicit mutations, IndexedDB owns local persistence, and the existing scheduler/pipeline already manages retries, cancellation, and concurrency. Adding another cache/retry layer would duplicate policy. Reconsider only if the app gains cacheable remote reads.
- Vitest or Bun test runner for unit/integration tests, plus Playwright for high-value browser workflows. Choose one unit-test setup and standardize it during migration.
- Vercel deployment using a standard Next.js build, rather than the current static “Other” configuration.

### Suggested route and module organization

```text
app/
  layout.tsx                 # document shell, metadata, global providers
  page.tsx                   # Home; first-visit entry decision
  dashboard/
    page.tsx                 # search workspace
  results/
    [itemId]/
      page.tsx               # optional shareable/in-app result detail route
  globals.css
components/
  home/
  dashboard/
  upload/
  queue/
  results/
  settings/
features/
  images/                    # validation, dedupe, compression
  search/                    # pipeline, API client, scheduler, normalization
  session/                   # IndexedDB repository, migrations, recovery
  export/                    # clipboard and CSV
lib/
  browser/                   # browser-only guards and object URL helpers
  routes/
public/
  icons/
  manifest.webmanifest
  sw.js                      # only if custom PWA behavior is retained
```

This is a proposed boundary, not a required exact tree. Keep the behavior modules independently testable and avoid premature abstraction.

## shadcn/ui component catalog and FrameFinder mapping

Catalog checked against the [official shadcn/ui Components page](https://ui.shadcn.com/docs/components) on 2026-11-19. The official set evolves; consult that page before adding components. shadcn/ui is a component source and convention, not a monolithic runtime UI framework: generated components live in the project and may be customized.

### Current official components

**Layout, navigation, and composition:** Accordion, Aspect Ratio, Breadcrumb, Collapsible, Direction, Menubar, Navigation Menu, Resizable, Scroll Area, Separator, Sidebar, Tabs.

**Actions and menus:** Button, Button Group, Command, Context Menu, Dropdown Menu, Toggle, Toggle Group.

**Forms and selection:** Calendar, Checkbox, Combobox, Date Picker, Field, Input, Input Group, Input OTP, Label, Native Select, Radio Group, Select, Slider, Switch, Textarea.

**Feedback and status:** Alert, Alert Dialog, Badge, Empty, Progress, Skeleton, Spinner, Toast, Tooltip.

**Overlays and disclosure:** Dialog, Drawer, Hover Card, Popover, Sheet.

**Content, data, and display:** Avatar, Card, Carousel, Chart, Data Table, Item, Kbd, Pagination, Table, Typography.

**Newer/specialized components:** Attachment, Bubble, Code Block, Marker, Message, Message Scroller, Questionnaire, Trace.

This catalog is the built-in Components list, not the full universe of community registry packages, blocks, templates, or AI Elements. The official site also provides a [Blocks library](https://ui.shadcn.com/blocks), [Charts](https://ui.shadcn.com/charts), community [Directory](https://ui.shadcn.com/docs/directory), and separate [AI Elements](https://ui.shadcn.com/docs/ai-elements). These are optional sources; FrameFinder should prefer the built-in component catalog and only add registry items when a concrete need justifies them.

The official AI Elements section is a separate set of AI-oriented UI patterns: Chain of Thought, Chat, Checkpoint, Confirmation, Context, File Tree, Inline Citation, Message, Model Selector, Plan, Prompt Input, Queue, Reasoning, Sources, Stack Trace, Subagent, Suggestion, Task, Terminal, Test Results, and Tool. These are not relevant to FrameFinder's current product behavior. Charts and Blocks are also separate collections rather than individual base components; browse their catalogs only if the product later needs a real data visualization or a larger precomposed section.

### Apply existing components before custom implementations

| FrameFinder need | Prefer shadcn/ui |
|---|---|
| Primary/secondary/icon actions | Button, Button Group |
| Queue/result surfaces | Card, Item, Badge |
| Progress and item state | Progress, Badge, Spinner, Skeleton |
| Empty, offline, and error messaging | Empty, Alert |
| Confirm clearing a session | Alert Dialog |
| Settings/help/details/CSV preview | Dialog; Drawer on small screens where appropriate |
| Mobile settings or navigation panel | Sheet or Drawer |
| Tooltips and keyboard hints | Tooltip, Kbd |
| Preferences and search controls | Field, Label, Switch, Slider, Checkbox, Select, Toggle Group |
| Results view selection | Tabs or Toggle Group |
| Tabular/export preview | Table; Data Table only if sorting/filtering/pagination is required |
| Long lists and constrained panels | Scroll Area |
| Home section/navigation structure | Breadcrumb or Navigation Menu only if the actual navigation warrants it |

The image upload/dropzone interaction is app-specific and may be custom, but compose it with shadcn Button, Field, Card, and Alert where useful. Do not rebuild generic dialogs, buttons, labels, badges, progress bars, switches, or accessible menu behavior from scratch when a suitable shadcn component exists.

## Stitch ZIP review

Reviewed all four HTML exports and `framefinder_design_system.md` from `~/Downloads/stitch_framefinder_anime_scene_search.zip`. The archive contains **desktop Home, desktop Dashboard, mobile Home, mobile Dashboard, and the design-system document**. It contains no bundled image directory despite references from the HTML.

### Design direction to carry forward

- Cinematic dark “screening room” styling with navy/slate surfaces, restrained cyan primary actions, coral accents, thin borders, and minimal decoration.
- Design tokens specify `#0B0E17` canvas, `#121624` low surface, `#181D2F` card surface, `#2EE6D6` primary, and `#FF7A7A` secondary accent.
- Typography proposal: Afacad Flux for display/headlines, Instrument Sans for UI/body, and Source Code Pro for timestamps and numeric metadata.
- Desktop target: 1280px max content width and a two-column dashboard (upload/queue + results). Mobile target: a single stacked workspace, compact header, full-width primary action, and minimum 44px touch targets.
- Motion is restrained (120–200ms) and should honor `prefers-reduced-motion`.
- Home content: hero headline “Find the anime behind the frame,” preview of input frame → match, three-step explanation, privacy disclosure, and “Open FrameFinder” CTA.
- Dashboard content: connection status, upload queue, search action, progress summary, results, CSV export, help/settings, details, and empty/loading/error/offline states.

### Prototype status and migration cautions

- These files are **visual prototypes, not working application implementations**. Dashboard actions use sample data and `setTimeout` simulations; they do not call trace.moe, persist the queue, run the real image pipeline, or implement actual retry behavior.
- The “offline” control in the prototypes is a state-preview toggle. Production behavior should use real `navigator.onLine`/online/offline events and still handle request failures independently.
- Dashboard Home/first-visit behavior writes `framefinder_visited` when the Dashboard loads; Home redirects returning users, with an `about=1` escape. Reimplement this with real Next routes and a hydration-safe preference check; keep the behavior but do not copy the static relative HTML paths.
- The prototypes use Tailwind via the CDN and inline Tailwind config. The Next.js app should use the project-installed Tailwind setup and shadcn/ui, not the CDN.
- The desktop and mobile versions duplicate full pages. Implement one responsive route per page; use responsive Tailwind composition rather than separate desktop/mobile applications.
- The HTML builds queue/results with interpolated `innerHTML` and values such as filenames/titles. Do not port that rendering pattern; render data as React text/props and keep URL validation and CSV escaping protections.
- Several image sources are external Google-hosted URLs. The Dashboard sample entries reference missing `../../images/frame_*.jpg` files, and mobile HTML references an absent `uploads/icon-192-b0c64c.png`. Replace prototype imagery with the user-provided assets or safe local placeholders; do not assume these references work in the migrated app.
- The file picker/dropzone and paste interactions are represented, but there is no actual image deduplication or preview creation in the prototype. Implement those through the existing tested image-domain behavior.
- Settings mock includes “Cut black borders” and reset-welcome preference. Check current app settings before adopting the border-cropping toggle; it is not established as current production functionality. The welcome preference aligns with the requested first-visit behavior.
- The design-system document mentions a `components/` sticker-sheet directory that is **not included** in the archive. It lists Badge, Button, Card, and Typography variants only; use shadcn/ui as the component source rather than expecting those HTML component files.

### Archive files staged for review

The ZIP was read-only inspected and extracted to `/tmp/opencode/framefinder-stitch/` for analysis. No files from the archive were copied into the repository and no application code was changed.

### Rendering and client boundaries

- Home can be server-rendered for fast initial display and metadata, but its first-visit redirect decision depends on browser storage.
- Do not read `localStorage`, IndexedDB, `navigator`, or `window` during server rendering. Resolve first-visit routing in a small client entry component after hydration, or use middleware only if the preference is intentionally moved to a cookie.
- The Dashboard and all features that use file inputs, Canvas, IndexedDB, clipboard, object URLs, or browser network state must be client components (or be dynamically loaded behind a client boundary).
- Keep the route shell and static explanatory content server-renderable; isolate interactive workspace components instead of marking the entire app client-side without need.
- Avoid hydration flashes that expose the wrong page: use a neutral loading/splash state while the first-visit preference is read, or use a cookie if server-side route selection is required.

### Data and API boundaries

- Keep IndexedDB as the session store. The Next.js server has no access to the user's browser database.
- Preserve the existing database name/version and record shape initially to support same-origin migration. Add explicit schema upgrades rather than silently replacing the data model.
- Keep trace.moe calls browser-to-service by default. A Next.js Route Handler would proxy image bytes, introduce server bandwidth/privacy/retention questions, and change the current trust boundary. Only add one if there is a separately justified product requirement and trace.moe terms/CORS behavior are reviewed.
- Use typed interfaces for queue items, search settings, normalized matches, and persisted records. Validate untrusted API responses at runtime; TypeScript types alone do not validate network data.
- Use `AbortController` for cancellation and ensure React unmounts do not leave requests, timers, or object URLs alive.

### PWA and offline recommendation

Next.js's generated chunks and route assets make the current hand-maintained shell list unsuitable as-is. If offline installability is still required:

1. Decide explicitly whether to retain PWA support as a product requirement.
2. Use a Next-compatible service-worker setup or a carefully maintained custom worker; do not cache arbitrary Next build assets without understanding versioning and navigation behavior.
3. Precache the minimum app shell and use runtime caching only for same-origin static assets.
4. Never cache trace.moe POST search requests or image payloads.
5. Test cold offline launch, updated deployments, route chunks, IndexedDB restore, and offline-to-online recovery.
6. Fix the current missing shell dependency: `src/app.js` imports `src/search/pipeline.js`, but `src/pwa.js` does not include it in `SHELL_FILES`.

If PWA/offline capability is not needed in the redesigned product, it can be removed deliberately; it should not disappear accidentally during migration.

## Migration plan

### Phase 0 — Baseline and design inputs

- Treat current behavior and tests as the behavioral specification.
- Capture baseline examples for image intake, status transitions, preferences, results, CSV, session restore, cancellation, and rate limiting.
- Wait for the user-provided image assets and Stitch direction before finalizing brand styling and page composition.
- Confirm whether PWA/offline support and the four current result layouts are still desired capabilities.

### Phase 1 — Next.js foundation

- Add the Next.js App Router and TypeScript configuration without removing the current app yet.
- Create Home and Dashboard routes and verify production Vercel deployment/preview behavior.
- Add a hydration-safe first-visit decision and persistent “entered app” preference.
- Configure test, lint, type-check, and build scripts.

### Phase 2 — Extract and port domain behavior

- Port image validation/deduplication, compression, normalization, scheduler, and pipeline with minimal behavior changes.
- Add types and browser dependency injection, preserving existing unit tests as acceptance checks.
- Keep direct browser-to-trace.moe requests and test API error, timeout, abort, retry, and 429 cases.

### Phase 3 — Persistence and user workflows

- Implement the IndexedDB repository and migration compatibility.
- Test restore, interrupted work, deletion, clearing, storage failure, and preference persistence in a real browser as well as a fake IndexedDB environment.
- Implement upload, queue, search progress, results, details, copy, and CSV export end-to-end.

### Phase 4 — Replaceable UI and PWA decision

- Apply the forthcoming visual assets and approved Stitch design. Existing CSS, layouts, branding, and component presentation are not migration constraints.
- Add accessible keyboard, screen-reader, responsive, and empty/loading/error/offline states.
- Rebuild or remove PWA behavior intentionally and validate real offline scenarios if retained.

### Phase 5 — Cutover

- Deploy the Next.js app to a preview URL on the same site origin/domain where possible.
- Preserve origin and IndexedDB database identity to retain browser-local sessions. Browser storage is origin-scoped; changing domain or protocol prevents the new origin from reading the old database.
- Run regression and manual verification, then switch production traffic.
- Keep a documented rollback path until production behavior and data restoration are confirmed.

## Recommendations and priority

| Priority | Recommendation | Why |
|---|---|---|
| P0 | Define a feature acceptance checklist before porting | “Functionality intact” needs testable behavior independent of current visuals |
| P0 | Keep image payloads and IndexedDB client-side | Preserves current privacy boundary and avoids unnecessary server upload/storage |
| P0 | Preserve origin and IndexedDB schema during cutover | Avoids stranding existing browser-local sessions |
| P0 | Treat first-visit Home routing as hydration-sensitive | Prevents flashing/redirect loops in a server-rendered app |
| P1 | Port search scheduling/pipeline separately from React | Keeps cancellation, retry, and rate-limit behavior testable |
| P1 | Add TypeScript, lint, type-check, build, and browser tests | Catches integration issues that the current unit suite cannot |
| P1 | Make a conscious PWA decision and test it independently | Next.js route chunking changes the current static-shell assumptions |
| P2 | Consider Web Workers/OffscreenCanvas only after measurement | Main-thread image processing is a potential performance issue, but adds complexity |
| P2 | Serialize/debounce preference persistence | Reduces overlapping writes from rapid control changes |
| P2 | Add file-size/dimension guardrails and memory testing | Whole-file fingerprinting and image decoding can be expensive for large inputs |

## Current known issue and baseline verification

- **Legacy PWA issue:** `src/pwa.js` omits `src/search/pipeline.js` from its shell asset list even though `src/app.js` imports it. The legacy app's cold offline startup can fail if the module is not already cached. The new Next service worker uses a separate cache namespace.
- **Tooling status:** `package.json` includes Next.js dev/start/build, TypeScript type-check, Bun unit tests, and Playwright browser tests. Linting is not yet configured. The production build script exists but has not been run.
- **Performance risks to evaluate:** whole-file reads for image fingerprints and main-thread image decoding/compression.
- **Current tests:** `bun test`: **56 passing, 0 failing, 205 expectations across 15 files** (rerun after Vercel config change).
- **Browser tests:** `bun run test:e2e`: **7 passing** (Chromium).
- **Working tree at documentation time:** `icons/logo-eye.svg` and `icons/logo-kitten-film.svg` were already untracked; they are user files and were not changed.

## Remaining migration work

- Browser-verify cold offline launch, route assets, and service-worker updates for the Next app.
- Complete manual accessibility, mobile, offline/PWA, storage lifecycle, and live API checks.
- Review final behavior and Stitch imagery with the user-provided assets before production cutover.
- Preserve the current origin and IndexedDB database identity when switching deployment to avoid stranding saved sessions.
