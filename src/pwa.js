export const CACHE_PREFIX = 'framefinder-shell-';
export const CACHE_VERSION = 'v2';

export const SHELL_FILES = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/logo-film-character.svg',
  './src/app.js', './src/pwa.js',
  './src/storage/session-store.js', './src/results/export.js', './src/results/navigation.js',
  './src/settings.js',
  './src/images/compress.js', './src/images/files.js',
  './src/search/normalize.js', './src/search/client.js', './src/search/scheduler.js',
];

export function cacheName(version = CACHE_VERSION) {
  return `${CACHE_PREFIX}${version}`;
}

export function resolveShellUrls(baseUrl, files = SHELL_FILES) {
  const base = new URL('./', baseUrl);
  return files.map(file => new URL(file, base).href);
}

export function shouldHandleRequest(request, appBaseUrl, apiOrigin = 'https://api.trace.moe') {
  const url = new URL(request.url);
  const base = new URL('./', appBaseUrl);
  if (request.method !== 'GET' || url.origin !== base.origin) return false;
  if (url.hostname === new URL(apiOrigin).hostname || url.hostname === 'trace.moe' || url.hostname.endsWith('.trace.moe') || !url.href.startsWith(base.href)) return false;
  return true;
}
