import { describe, expect, test } from "bun:test";
import { access, readFile } from "node:fs/promises";

describe("Next.js PWA shell", () => {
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
});
