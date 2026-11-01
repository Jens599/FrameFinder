import { describe, expect, test } from "bun:test";
import { normalizeResponse, orderMatches } from "../src/search/normalize.js";

describe("normalizeResponse", () => {
  test("falls back through English, romaji, and native titles and normalizes IDs/metadata", () => {
    const { matches } = normalizeResponse({ result: [
      { anilist: { id: 12, title: { english: "  English  " }, isAdult: false }, similarity: 1.2, image: "http://unsafe.test/a" },
      { anilist: 34, title: "ignored", similarity: "bad" },
      { anilist: { id: "56", title: { romaji: "Romaji" } }, similarity: -1 },
      { anilist: { title: { native: "Native" } }, similarity: 0.5 },
    ] });
    expect(matches.map((item) => item.title)).toEqual(["English", "Romaji", "Native"]);
    expect(matches.map((item) => item.anilistId)).toEqual([12, "56", null]);
    expect(matches[0]).toMatchObject({ rank: 1, similarity: 1, preview: null, adult: false });
    expect(matches[1]).toMatchObject({ rank: 3, similarity: 0, adult: null });
  });

  test("rejects malformed, empty, and untitled responses", () => {
    expect(() => normalizeResponse(null)).toThrow();
    expect(() => normalizeResponse({ result: [] })).toThrow();
    expect(() => normalizeResponse({ result: [{ anilist: { title: {} } }] })).toThrow(/without usable/);
  });
});

describe("orderMatches", () => {
  const matches = [
    { title: "Same", anilistId: 1, similarity: 0.99, adult: false, rank: 1 },
    { title: "Same", anilistId: 1, similarity: 0.9, adult: true, rank: 2 },
    { title: "Other", anilistId: 2, similarity: 0.85, adult: true, rank: 3 },
  ];
  test("orders similarity, prioritizes eligible adult matches with similarity tie-break, and supports unique titles", () => {
    expect(orderMatches(matches, {}).map((m) => m.rank)).toEqual([1, 2, 3]);
    expect(orderMatches(matches, { mode: "adult", adultThreshold: 0.8 }).map((m) => m.rank)).toEqual([2, 3, 1]);
    expect(orderMatches(matches, { unique: true }).map((m) => m.rank)).toEqual([1, 3]);
  });
});
