import { CACHE_PREFIX, CACHE_VERSION, SHELL_FILES, cacheName, shouldHandleRequest } from './src/pwa.js';

const baseUrl = new URL('./', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName());
    await cache.addAll(SHELL_FILES.map(path => new URL(path, baseUrl).href));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== cacheName(CACHE_VERSION)).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (!shouldHandleRequest(request, baseUrl)) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(cacheName());
          await cache.put(new URL('./index.html', baseUrl).href, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(new URL('./index.html', baseUrl).href)) || Response.error();
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(cacheName());
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(url.href, response.clone());
      return response;
    } catch {
      return (await cache.match(url.href)) || Response.error();
    }
  })());
});
