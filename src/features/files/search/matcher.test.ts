import { describe, expect, it } from "vitest";
import { buildSearchPattern, findLineMatches, type PatternOptions } from "./matcher";

const plain: PatternOptions = { caseSensitive: false, wholeWord: false, regex: false };

function regexFor(query: string, options: Partial<PatternOptions> = {}): RegExp {
  const pattern = buildSearchPattern(query, { ...plain, ...options });
  if (pattern.kind !== "ok") throw new Error(`expected a pattern, got ${pattern.kind}`);
  return pattern.regex;
}

describe("buildSearchPattern", () => {
  it("matches literal text, special characters included", () => {
    const regex = regexFor("a.b(c)");
    expect(findLineMatches("a.b(c) axb(c)", regex, 10)).toHaveLength(1);
    expect(findLineMatches("key-value a/b [x] {y} ^$|\\", regexFor("key-value a/b [x] {y} ^$|\\"), 10)).toHaveLength(1);
  });

  it("ignores case unless asked", () => {
    expect(findLineMatches("Memo memo MEMO", regexFor("memo"), 10)).toHaveLength(3);
    expect(findLineMatches("Memo memo MEMO", regexFor("memo", { caseSensitive: true }), 10)).toHaveLength(1);
  });

  it("matches whole words, Korean included", () => {
    const regex = regexFor("메모", { wholeWord: true });
    expect(findLineMatches("메모 메모장 새메모 (메모)", regex, 10).map((match) => match.column)).toEqual([0, 12]);
    expect(findLineMatches("user users user_id", regexFor("user", { wholeWord: true }), 10)).toHaveLength(1);
  });

  it("uses the query as a regular expression when asked", () => {
    const regex = regexFor("fun \\w+\\(", { regex: true });
    expect(findLineMatches("fun main() {\nfun run(x)", regex, 10).map((match) => match.line)).toEqual([1, 2]);
  });

  it("reports a broken regular expression instead of throwing", () => {
    expect(buildSearchPattern("(unclosed", { ...plain, regex: true })).toMatchObject({ kind: "error" });
  });

  it("does nothing for an empty query", () => {
    expect(buildSearchPattern("", plain)).toEqual({ kind: "empty" });
  });
});

describe("findLineMatches", () => {
  it("gives 1-based lines and 0-based columns", () => {
    const matches = findLineMatches("one\r\ntwo one\n", regexFor("one"), 10);
    expect(matches.map(({ line, column, length }) => ({ line, column, length }))).toEqual([
      { line: 1, column: 0, length: 3 },
      { line: 2, column: 4, length: 3 },
    ]);
  });

  it("skips empty matches", () => {
    expect(findLineMatches("abc\n\nx", regexFor("^", { regex: true }), 10)).toEqual([]);
  });

  it("stops at the limit", () => {
    expect(findLineMatches("a a a a", regexFor("a"), 2)).toHaveLength(2);
  });

  it("trims long lines around the match", () => {
    const line = `${"x".repeat(100)}needle${"y".repeat(500)}`;
    const [match] = findLineMatches(line, regexFor("needle"), 1);
    expect(match.preview.startsWith("…")).toBe(true);
    expect(match.preview.slice(match.previewColumn, match.previewColumn + match.length)).toBe("needle");
    expect(match.preview.length).toBeLessThanOrEqual(201);
  });
});
