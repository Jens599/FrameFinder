import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { CACHE_VERSION, cacheName, resolveShellUrls, shouldHandleRequest, SHELL_FILES } from '../src/pwa.js';

describe('PWA shell configuration', () => {
  test('manifest is installable and uses relative local icons at required sizes', async () => {
    const manifest = JSON.parse(await readFile(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
    expect(manifest.name).toContain('FrameFinder');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.icons.map(icon => [icon.src, icon.sizes, icon.type])).toEqual([
      ['./icons/icon-192.png', '192x192', 'image/png'],
      ['./icons/icon-512.png', '512x512', 'image/png'],
    ]);
    const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain('rel="icon" type="image/svg+xml" href="./icons/logo-film-character.svg"');
    expect(html).toContain('<img class="mark" src="./icons/logo-film-character.svg" alt="" aria-hidden="true">');
    expect(html).not.toContain('<span class="mark">F</span>');
  });

  test.each([
    ['https://framefinder.vercel.app/', 'https://framefinder.vercel.app/'],
    ['https://framefinder-git-feature-team.vercel.app/', 'https://framefinder-git-feature-team.vercel.app/'],
    ['https://example.test/tools/framefinder/', 'https://example.test/tools/framefinder/'],
  ])('resolves shell URLs relative to deployment base %s', (base, expectedBase) => {
    const urls = resolveShellUrls(base);
    expect(urls).toHaveLength(SHELL_FILES.length);
    expect(urls.every(url => url.startsWith(expectedBase))).toBe(true);
    expect(urls).toContain(`${expectedBase}src/app.js`);
    expect(urls).toContain(`${expectedBase}src/settings.js`);
    expect(urls).toContain(`${expectedBase}src/results/navigation.js`);
    expect(SHELL_FILES).toContain('./icons/logo-film-character.svg');
    expect(SHELL_FILES).toContain('./icons/icon-192.png');
    expect(SHELL_FILES).toContain('./icons/icon-512.png');
    expect(CACHE_VERSION).toBe('v2');
    expect(cacheName()).toMatch(/^framefinder-shell-/);
  });

  test('bypasses POST, external origins, and trace.moe requests', () => {
    const base = 'https://framefinder.vercel.app/';
    expect(shouldHandleRequest(new Request(`${base}src/app.js`), base)).toBe(true);
    expect(shouldHandleRequest(new Request(`${base}search`, { method: 'POST' }), base)).toBe(false);
    expect(shouldHandleRequest(new Request('https://api.trace.moe/search', { method: 'POST' }), base)).toBe(false);
    expect(shouldHandleRequest(new Request('https://outside.example/app.js'), base)).toBe(false);
  });
});
