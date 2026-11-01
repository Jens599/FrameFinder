import { describe, expect, test } from "bun:test";
import { fingerprint, findDuplicate, imagesFromClipboard, isAcceptedImage, sameBytes } from "../src/images/files.js";

const file = (content, type = "image/png") => new Blob([content], { type });

describe("image file helpers", () => {
  test("filters MIME types and compares exact bytes rather than size", async () => {
    expect(isAcceptedImage(file("a"))).toBe(true);
    expect(isAcceptedImage(file("a", "image/gif"))).toBe(false);
    expect(await sameBytes(file("ab"), file("ac"))).toBe(false);
    expect(await sameBytes(file("ab"), file("ab"))).toBe(true);
  });

  test("fingerprints with SHA-256 or exact-byte fallback; deduplicates exact matches", async () => {
    const digest = await fingerprint(file("pixels"));
    expect(digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(await fingerprint(file("pixels"), { cryptoImpl: null })).toBe("bytes:706978656c73");
    const existing = [{ file: file("pixels"), hash: "shared" }];
    expect(await findDuplicate(file("pixels"), existing, { fingerprintImpl: async () => "shared" })).toBe(existing[0]);
    expect(await findDuplicate(file("pixela"), existing, { fingerprintImpl: async () => "shared" })).toBeNull();
  });

  test("extracts supported clipboard images without consuming text-only paste", () => {
    const png = file("pixel");
    const clipboardData = { items: [
      { kind: "string", type: "text/plain", getAsFile: () => null },
      { kind: "file", type: "image/gif", getAsFile: () => file("gif", "image/gif") },
      { kind: "file", type: "image/png", getAsFile: () => png },
      { kind: "file", type: "image/jpeg", getAsFile: () => null },
    ] };
    expect(imagesFromClipboard(clipboardData)).toEqual([png]);
    expect(imagesFromClipboard({ items: [{ kind: "string", type: "text/plain" }] })).toEqual([]);
    expect(imagesFromClipboard(null)).toEqual([]);
  });
});
