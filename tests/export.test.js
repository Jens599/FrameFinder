import { describe, expect, test } from "bun:test";
import { csvCell, serializeCSV } from "../src/results/export.js";

describe("CSV export", () => {
  test("quotes every cell and escapes quotes, commas, and line breaks", () => {
    expect(serializeCSV([["a,b", 'say "yes"', "line1\nline2"]])).toBe('"a,b","say ""yes""","line1\nline2"');
  });

  test("neutralizes spreadsheet formulas after leading whitespace", () => {
    for (const prefix of ["=", "+", "-", "@", "  ="]) expect(csvCell(`${prefix}1+1`)).toBe(`"'${prefix}1+1"`);
  });
});
