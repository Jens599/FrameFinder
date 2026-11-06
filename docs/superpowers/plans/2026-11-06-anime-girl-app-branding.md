# Anime-Girl App Branding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace FrameFinder's header mark, browser favicon, and installable PWA icons with the selected pixel-art anime-girl film-frame logo.

**Architecture:** Keep `icons/logo-film-character.svg` as the scalable shared logo. Reference it from the header and favicon, create same-artwork PNG exports at the manifest's existing dimensions, and list all new logo assets in the service-worker shell cache. Increase the cache version so existing installs fetch the updated shell and icons.

**Tech Stack:** Static HTML/CSS, Web App Manifest, service worker, Bun test runner, Python Pillow for one-time PNG export only (no runtime/build dependency).

## Global Constraints

- Keep the FrameFinder name, app layout, colors, and features unchanged.
- Reuse established relative asset paths and the static-site structure.
- Do not add a build step or a runtime dependency.
- Preserve transparency in the square PNG exports.

---

## File map

- Modify `index.html`: use the SVG favicon and replace the text `F` with an accessible decorative logo image in the header.
- Modify `styles.css`: size the header logo image to fit the existing brand row without changing the established palette or spacing materially.
- Modify `manifest.webmanifest`: retain its two PNG icon entries and paths, whose files will be regenerated with the anime-girl artwork.
- Modify `icons/icon-192.png` and `icons/icon-512.png`: replace artwork with square exports at 192×192 and 512×512.
- Modify `src/pwa.js`: precache the SVG and PNG icons and increment `CACHE_VERSION` from `v1` to `v2`.
- Modify `tests/pwa.test.js`: assert the header/favicon references, manifest icon definitions, and precache entries.
- Reuse `icons/logo-film-character.svg` as the vector artwork source; leave the other generated logo files untouched.

### Task 1: Add focused branding assertions

**Files:**
- Modify: `tests/pwa.test.js`
- Test: `tests/pwa.test.js`

**Interfaces:**
- Consumes: `SHELL_FILES` and the existing manifest schema.
- Produces: regression checks for the selected logo paths, required icon sizes, and cache version.

- [ ] **Step 1: Add assertions for manifest and HTML brand references**

Extend the PWA manifest test to check the current PNG icon paths remain `./icons/icon-192.png` and `./icons/icon-512.png`, and read `index.html` to assert its favicon uses `./icons/logo-film-character.svg` and the header includes that image path with empty alt text. Assert the page no longer contains `<span class="mark">F</span>`.

- [ ] **Step 2: Add assertions for precached assets and cache version**

In the shell URL test, assert `SHELL_FILES` contains `./icons/logo-film-character.svg`, `./icons/icon-192.png`, and `./icons/icon-512.png`, and assert `CACHE_VERSION` is `v2` (import it from `src/pwa.js`).

- [ ] **Step 3: Run the focused test and verify it fails before implementation**

Run: `bun test tests/pwa.test.js`

Expected: FAIL because the HTML, shell asset list, and cache version still contain the old branding configuration.

### Task 2: Install the anime-girl logo assets and update app references

**Files:**
- Modify: `index.html`
- Modify: `styles.css`
- Modify: `manifest.webmanifest`
- Modify: `icons/icon-192.png`
- Modify: `icons/icon-512.png`
- Modify: `src/pwa.js`
- Test: `tests/pwa.test.js`

**Interfaces:**
- Consumes: `icons/logo-film-character.svg` and the original generated anime-girl PNG `/tmp/opencode/images/ses_e4fbf81eeffefX4J3jRKB7iAo1/image_1b0438bc1001C7EYiebgISjMl9.png`.
- Produces: header/favicon/SVG references, 192px/512px transparent PWA PNGs, service-worker precache entries, cache version `v2`.

- [ ] **Step 1: Generate the manifest PNG icon files from the selected artwork**

Use Python Pillow for this one-time asset export; do not add a script or runtime package. Preserve the alpha channel and resize the original square artwork to the exact output sizes:

```sh
python3 - <<'PY'
from PIL import Image
from pathlib import Path

source = Path('/tmp/opencode/images/ses_e4fbf81eeffefX4J3jRKB7iAo1/image_1b0438bc1001C7EYiebgISjMl9.png')
image = Image.open(source).convert('RGBA')
for size in (192, 512):
    image.resize((size, size), Image.Resampling.LANCZOS).save(f'icons/icon-{size}.png', optimize=True)
PY
```

- [ ] **Step 2: Replace the header F mark with the SVG logo**

In `index.html`, replace `<span class="mark">F</span>` with `<img class="mark" src="./icons/logo-film-character.svg" alt="" aria-hidden="true">`. Set the favicon link to `rel="icon" type="image/svg+xml" href="./icons/logo-film-character.svg"`.

- [ ] **Step 3: Adapt the existing mark styles for the image**

In `styles.css`, update `.mark` to display as a 34px square image with `object-fit:contain` and a modest radius. Remove its lime background, text color, and grid-centering declarations; preserve the current brand row alignment and gap.

- [ ] **Step 4: Keep the manifest icon declarations aligned with regenerated PNGs**

Leave manifest paths, sizes, and MIME types unchanged: 192×192 and 512×512 `image/png`. Confirm the generated assets are transparent square PNGs and that the manifest still declares `purpose: "any"`.

- [ ] **Step 5: Update service-worker shell assets and invalidate the old cache**

In `src/pwa.js`, change `CACHE_VERSION` to `v2` and add `./icons/logo-film-character.svg` to `SHELL_FILES` alongside the existing PNG icon paths. Retain all unrelated entries and cache behavior.

- [ ] **Step 6: Run the focused test suite**

Run: `bun test tests/pwa.test.js`

Expected: PASS with the HTML, manifest, precache, and cache-version assertions.

### Task 3: Verify the complete app and generated assets

**Files:**
- Verify: `icons/icon-192.png`, `icons/icon-512.png`, `index.html`, `manifest.webmanifest`, `src/pwa.js`, `tests/pwa.test.js`

**Interfaces:**
- Consumes: the implemented brand asset references and PWA configuration.
- Produces: verified icon dimensions and a passing full test suite.

- [ ] **Step 1: Verify PNG dimensions and alpha channels**

Run:

```sh
python3 - <<'PY'
from PIL import Image
for size in (192, 512):
    image = Image.open(f'icons/icon-{size}.png')
    assert image.size == (size, size), (size, image.size)
    assert image.mode == 'RGBA', (size, image.mode)
    assert image.getchannel('A').getextrema()[0] < 255, f'{size}px icon lost transparency'
    print(f'icons/icon-{size}.png: {image.size}, {image.mode}, transparent')
PY
```

- [ ] **Step 2: Run all tests**

Run: `bun test`

Expected: all tests pass.

- [ ] **Step 3: Inspect the final diff**

Run: `git diff --check && git status --short`.

Expected: no whitespace errors; only the intended application icon, branding, service-worker, and test files are modified. Do not include or rewrite unrelated generated logos.
