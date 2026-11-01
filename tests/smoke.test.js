import { describe, expect, test } from "bun:test";
import { initializeApp } from "../src/app.js";

describe("application module", () => {
  test("exports the injectable initializeApp entry point", () => {
    expect(typeof initializeApp).toBe("function");
    expect(() => initializeApp({ documentRef: null, windowRef: null })).not.toThrow();
  });
});
