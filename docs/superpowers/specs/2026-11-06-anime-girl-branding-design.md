# FrameFinder anime-girl branding update

## Goal

Use the selected pixel-art anime girl peeking through a film frame as FrameFinder's consistent logo, replacing the current `F` header mark and existing browser/PWA icons.

## Scope

- Keep the FrameFinder name, app layout, colors, and features unchanged.
- Show `icons/logo-film-character.svg` in the header in place of the text `F` mark.
- Use the SVG as the browser favicon.
- Replace the manifest's 192px and 512px PNG icons with raster exports of the selected artwork; retain the existing manifest icon sizes and types for installability.
- Include the SVG and PNG icon files in the service-worker shell cache and increment its cache version so installed clients receive the new branding.
- Update PWA tests to assert the selected assets and cache entries.

## Implementation notes

Use the existing generated vector asset `icons/logo-film-character.svg` for scalable browser/header usage. Generate square PNG exports at the manifest's declared sizes from the same source artwork, preserving transparency. Reuse the established relative asset paths and static-site structure; do not add a build step or a runtime dependency.

## Verification

- Run the Bun test suite and check the PWA tests for manifest paths, dimensions, and service-worker shell entries.
- Confirm the header and favicon reference the new logo and the app name/theme remain unchanged.
- Confirm the generated PNG files are valid square 192px and 512px assets.
