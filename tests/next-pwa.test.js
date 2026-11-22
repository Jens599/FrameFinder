import { describe, expect, test } from "bun:test";
import { access, readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

async function createWorkerHarness() {
  const listeners = new Map();
  const storedCaches = new Map();
  let offline = false;
  const responseFor = (url) => new Response(
    url.endsWith("/dashboard") ? "<dashboard-shell>" : "<home-shell>",
    { headers: { "content-type": "text/html" } },
  );
  const fetch = async (input) => {
    if (offline) throw new TypeError("Network unavailable");
    return responseFor(typeof input === "string" ? input : input.url);
  };
  const cacheFor = (name) => {
    if (!storedCaches.has(name)) {
      const entries = new Map();
      const keyFor = (request) => typeof request === "string" ? request : request.url;
      storedCaches.set(name, {
        async put(request, response) {
          entries.set(keyFor(request), response.clone());
        },
        async match(request) {
          return entries.get(keyFor(request))?.clone();
        },
        async addAll(urls) {
          await Promise.all(urls.map(async (url) => {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`Precache failed: ${url}`);
            await this.put(url, response);
          }));
        },
      });
    }
    return storedCaches.get(name);
  };
  const self = {
    registration: { scope: "https://framefinder.example/" },
    clients: { claim: async () => {} },
    addEventListener: (type, listener) => listeners.set(type, listener),
    skipWaiting: async () => {},
  };
  const caches = {
    open: async (name) => cacheFor(name),
    keys: async () => [...storedCaches.keys()],
    delete: async (name) => storedCaches.delete(name),
  };

  const source = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  runInNewContext(source, { self, caches, URL, fetch, Response });
  return { listeners, caches, storedCaches, setOffline: (value) => { offline = value; } };
}

async function dispatch(listeners, type, event) {
  let pending;
  listeners.get(type)({
    ...event,
    waitUntil: (promise) => { pending = promise; },
    respondWith: (promise) => { pending = promise; },
  });
  return pending;
}

describe("Next.js PWA shell", () => {
  test("Vercel uses the Next.js framework for migration-branch deployments", async () => {
    const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
    expect(config.framework).toBe("nextjs");
  });

  test("manifest uses root-scoped local icon assets", async () => {
    const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.map(({ src }) => src)).toEqual([
      "/icons/icon-192.png",
      "/icons/icon-512.png",
    ]);
    await access(new URL("../public/icons/icon-192.png", import.meta.url));
    await access(new URL("../public/icons/icon-512.png", import.meta.url));
  });

  test("worker precaches both routes and only handles same-origin GET requests", async () => {
    const worker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
    expect(worker).toContain('"/"');
    expect(worker).toContain('"/dashboard"');
    expect(worker).toContain('request.method !== "GET"');
    expect(worker).toContain("url.origin !== APP_SCOPE.origin");
    expect(worker).toContain('includes("text/x-component")');
    expect(worker).not.toContain("api.trace.moe");
  });

  test("worker serves the cached dashboard offline and leaves API posts untouched", async () => {
    const harness = await createWorkerHarness();
    await dispatch(harness.listeners, "install", {});
    harness.setOffline(true);

    const response = await dispatch(harness.listeners, "fetch", {
      request: {
        method: "GET",
        url: "https://framefinder.example/dashboard",
        mode: "navigate",
        headers: new Headers({ accept: "text/html" }),
      },
    });
    expect(await response.text()).toBe("<dashboard-shell>");

    let intercepted = false;
    await harness.listeners.get("fetch")({
      request: {
        method: "POST",
        url: "https://api.trace.moe/search",
        mode: "cors",
        headers: new Headers(),
      },
      respondWith: () => { intercepted = true; },
    });
    expect(intercepted).toBe(false);
  });
});
