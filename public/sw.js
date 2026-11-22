const CACHE_PREFIX = "framefinder-next-shell-";
const CACHE_VERSION = "v1";
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;
const APP_SHELL = [
  "/",
  "/dashboard",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/logo-film-character.svg",
];
const APP_SCOPE = new URL(self.registration.scope);

async function cacheRouteAndChunks(cache, routeUrl) {
  const response = await fetch(routeUrl);
  if (!response.ok) throw new Error(`Could not cache app route: ${routeUrl}`);
  await cache.put(routeUrl, response.clone());

  const html = await response.clone().text();
  const assetUrls = [...html.matchAll(/(?:src|href)=["']([^"']*\/_next\/static\/[^"']+)["']/g)]
    .map((match) => new URL(match[1], APP_SCOPE).href)
    .filter((url) => new URL(url).origin === APP_SCOPE.origin);
  await Promise.all(assetUrls.map(async (assetUrl) => {
    const asset = await fetch(assetUrl);
    if (asset.ok) await cache.put(assetUrl, asset);
  }));
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const routes = APP_SHELL.slice(0, 2).map((path) => new URL(path, APP_SCOPE).href);
    const assets = APP_SHELL.slice(2).map((path) => new URL(path, APP_SCOPE).href);
    await Promise.all(routes.map((url) => cacheRouteAndChunks(cache, url)));
    await cache.addAll(assets);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== APP_SCOPE.origin || !url.href.startsWith(APP_SCOPE.href)) return;
  if (request.headers.get("accept")?.includes("text/x-component")) return;
  if (url.pathname.startsWith("/_next/data/")) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) {
          await cache.put(request, response.clone());
          if (response.headers.get("content-type")?.includes("text/html")) {
            const html = await response.clone().text();
            const assetUrls = [...html.matchAll(/(?:src|href)=["']([^"']*\/_next\/static\/[^"']+)["']/g)]
              .map((match) => new URL(match[1], APP_SCOPE).href)
              .filter((assetUrl) => new URL(assetUrl).origin === APP_SCOPE.origin);
            await Promise.all(assetUrls.map(async (assetUrl) => {
              const asset = await fetch(assetUrl);
              if (asset.ok) await cache.put(assetUrl, asset);
            }));
          }
        }
        return response;
      } catch {
        return (await cache.match(request))
          ?? (await cache.match(url.pathname))
          ?? (await cache.match(new URL("/", APP_SCOPE).href))
          ?? Response.error();
      }
    })());
    return;
  }

  const isAppAsset = url.pathname.startsWith("/_next/static/")
    || ["script", "style", "font", "image", "manifest"].includes(request.destination);
  if (!isAppAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return (await cache.match(request)) ?? Response.error();
    }
  })());
});
