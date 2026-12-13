import { describe, expect, it } from "vitest";
import { parseFrontmatter, splitFrontmatter } from "./frontmatter";

describe("splitFrontmatter", () => {
  it("separates the YAML block from the body", () => {
    expect(splitFrontmatter("---\ntitle: A\n---\n# Body\n")).toEqual({ yaml: "title: A", body: "# Body\n" });
  });

  it("handles Windows line endings", () => {
    expect(splitFrontmatter("---\r\ntitle: A\r\n---\r\nBody")).toEqual({ yaml: "title: A", body: "Body" });
  });

  it("accepts an empty block and a file that is only frontmatter", () => {
    expect(splitFrontmatter("---\n---\nBody")).toEqual({ yaml: "", body: "Body" });
    expect(splitFrontmatter("---\ntitle: A\n---")).toEqual({ yaml: "title: A", body: "" });
  });

  it("leaves documents without frontmatter alone", () => {
    expect(splitFrontmatter("# Title\n---\n")).toEqual({ yaml: null, body: "# Title\n---\n" });
    expect(splitFrontmatter("---\nnot closed")).toEqual({ yaml: null, body: "---\nnot closed" });
  });
});

describe("parseFrontmatter", () => {
  it("lifts the title out and keeps the other keys in order", () => {
    const result = parseFrontmatter("title: 주간 회고\nauthor: 나\ndraft: false");
    expect(result).toEqual({
      kind: "fields",
      title: "주간 회고",
      fields: [
        { key: "author", value: { kind: "text", text: "나" } },
        { key: "draft", value: { kind: "boolean", value: false } },
      ],
    });
  });

  it("shows dates the Korean way, keeping the written time", () => {
    const result = parseFrontmatter("date: 2026-12-13\nupdated: 2026-12-13T09:05:00+09:00");
    expect(result).toMatchObject({
      fields: [
        { key: "date", value: { kind: "date", text: "2026년 12월 13일" } },
        { key: "updated", value: { kind: "date", text: "2026년 12월 13일 09:05" } },
      ],
    });
  });

  it("turns lists into chips and nested maps into sub-rows", () => {
    const result = parseFrontmatter("tags: [retro, weekly, 3]\nmeta:\n  owner: me\n  stars: 5");
    expect(result).toMatchObject({
      fields: [
        { key: "tags", value: { kind: "list", items: ["retro", "weekly", "3"] } },
        {
          key: "meta",
          value: {
            kind: "nested",
            fields: [
              { key: "owner", value: { kind: "text", text: "me" } },
              { key: "stars", value: { kind: "text", text: "5" } },
            ],
          },
        },
      ],
    });
  });

  it("marks missing values as empty", () => {
    expect(parseFrontmatter("summary:")).toMatchObject({ fields: [{ key: "summary", value: { kind: "empty" } }] });
  });

  it("returns no fields for an empty block", () => {
    expect(parseFrontmatter("")).toEqual({ kind: "fields", title: null, fields: [] });
  });

  it("reports YAML it cannot read, keeping the raw text", () => {
    expect(parseFrontmatter("title: [unclosed")).toEqual({ kind: "invalid", raw: "title: [unclosed" });
    expect(parseFrontmatter("- just\n- a list")).toEqual({ kind: "invalid", raw: "- just\n- a list" });
  });
});
