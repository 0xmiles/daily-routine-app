import { describe, expect, it } from "vitest";
import { slugify, uniqueSlugs } from "./headings";

describe("slugify", () => {
  it("lower-cases, drops punctuation and joins words with hyphens", () => {
    expect(slugify("Hello, World!")).toBe("hello-world");
    expect(slugify("  API v2.0  ")).toBe("api-v20");
  });

  it("keeps Korean letters", () => {
    expect(slugify("설치 방법")).toBe("설치-방법");
  });
});

describe("uniqueSlugs", () => {
  it("numbers repeated headings like GitHub does", () => {
    expect(uniqueSlugs(["Setup", "Setup", "Usage", "Setup"])).toEqual(["setup", "setup-1", "usage", "setup-2"]);
  });

  it("gives headings without letters a fallback slug", () => {
    expect(uniqueSlugs(["!!!", "???"])).toEqual(["section", "section-1"]);
  });
});
