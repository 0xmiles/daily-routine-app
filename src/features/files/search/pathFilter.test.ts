import { describe, expect, it } from "vitest";
import { createPathFilter } from "./pathFilter";

describe("createPathFilter", () => {
  it("always skips .git and node_modules, at any depth", () => {
    const filter = createPathFilter({ gitignore: "", include: "", exclude: "" });
    expect(filter.skipsDirectory(".git")).toBe(true);
    expect(filter.skipsDirectory("node_modules")).toBe(true);
    expect(filter.skipsDirectory("packages/web/node_modules")).toBe(true);
    expect(filter.skipsDirectory("src")).toBe(false);
  });

  it("follows the root .gitignore", () => {
    const filter = createPathFilter({ gitignore: "dist/\n*.log\n/build\n", include: "", exclude: "" });
    expect(filter.skipsDirectory("dist")).toBe(true);
    expect(filter.skipsDirectory("web/dist")).toBe(true);
    expect(filter.skipsDirectory("build")).toBe(true);
    expect(filter.skipsDirectory("src/build")).toBe(false);
    expect(filter.includesFile("logs/server.log")).toBe(false);
    expect(filter.includesFile("src/index.ts")).toBe(true);
  });

  it("matches include patterns without a slash at any depth", () => {
    const filter = createPathFilter({ gitignore: "", include: "*.kt, *.kts", exclude: "" });
    expect(filter.includesFile("app/src/Main.kt")).toBe(true);
    expect(filter.includesFile("build.gradle.kts")).toBe(true);
    expect(filter.includesFile("README.md")).toBe(false);
  });

  it("matches patterns with a slash from the folder root", () => {
    const filter = createPathFilter({ gitignore: "", include: "", exclude: "test/**, *.snap" });
    expect(filter.skipsDirectory("test")).toBe(true);
    expect(filter.includesFile("test/a.ts")).toBe(false);
    expect(filter.includesFile("src/test/a.ts")).toBe(true);
    expect(filter.includesFile("src/__snapshots__/a.snap")).toBe(false);
  });

  it("finds dotfiles", () => {
    const filter = createPathFilter({ gitignore: "", include: "*.env*", exclude: "" });
    expect(filter.includesFile(".env.local")).toBe(true);
  });
});
