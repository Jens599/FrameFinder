import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { initializeApp } from "../src/app.js";

describe("application module", () => {
  test("exports the injectable initializeApp entry point", () => {
    expect(typeof initializeApp).toBe("function");
    expect(() => initializeApp({ documentRef: null, windowRef: null })).not.toThrow();
  });

  test("provides separate accessible preparation and API progress indicators", async () => {
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    expect(html).toContain('id="prepare-progress-label"');
    expect(html).toContain('id="prepare-progress-bar"');
    expect(html).toContain('id="search-progress-label"');
    expect(html).toContain('id="bar"');
    expect(html.match(/role="progressbar"/g)).toHaveLength(2);
  });
});
