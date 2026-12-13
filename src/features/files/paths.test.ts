import { describe, expect, it } from "vitest";
import { baseName, extensionOf, joinPath, parentPath, resolveRelativePath } from "./paths";

describe("joinPath / parentPath / baseName", () => {
  it("joins under the root without a leading slash", () => {
    expect(joinPath("", "a.md")).toBe("a.md");
    expect(joinPath("docs", "a.md")).toBe("docs/a.md");
  });

  it("splits a path into its folder and name", () => {
    expect(parentPath("docs/guide/a.md")).toBe("docs/guide");
    expect(parentPath("a.md")).toBe("");
    expect(baseName("docs/guide/a.md")).toBe("a.md");
    expect(baseName("a.md")).toBe("a.md");
  });
});

describe("extensionOf", () => {
  it("returns the lower-cased extension", () => {
    expect(extensionOf("README.MD")).toBe("md");
    expect(extensionOf("archive.tar.gz")).toBe("gz");
  });

  it("returns nothing for dotfiles and names without a dot", () => {
    expect(extensionOf(".gitignore")).toBe("");
    expect(extensionOf("Makefile")).toBe("");
  });
});

describe("resolveRelativePath", () => {
  it("resolves against the linking file's folder", () => {
    expect(resolveRelativePath("docs/a.md", "b.md")).toBe("docs/b.md");
    expect(resolveRelativePath("docs/a.md", "./img/x.png")).toBe("docs/img/x.png");
    expect(resolveRelativePath("docs/a.md", "../img/x.png")).toBe("img/x.png");
  });

  it("treats a leading slash as the opened folder's root", () => {
    expect(resolveRelativePath("docs/a.md", "/README.md")).toBe("README.md");
  });

  it("drops the hash and query and decodes escapes", () => {
    expect(resolveRelativePath("a.md", "b.md#setup")).toBe("b.md");
    expect(resolveRelativePath("a.md", "my%20notes.md?raw=1")).toBe("my notes.md");
  });

  it("refuses paths that climb out of the opened folder", () => {
    expect(resolveRelativePath("docs/a.md", "../../secret.txt")).toBeNull();
    expect(resolveRelativePath("a.md", "..")).toBeNull();
  });

  it("refuses URLs and same-page anchors", () => {
    expect(resolveRelativePath("a.md", "https://example.com/x.md")).toBeNull();
    expect(resolveRelativePath("a.md", "mailto:me@example.com")).toBeNull();
    expect(resolveRelativePath("a.md", "//cdn.example.com/x.png")).toBeNull();
    expect(resolveRelativePath("a.md", "#intro")).toBeNull();
  });

  it("refuses malformed escapes", () => {
    expect(resolveRelativePath("a.md", "%E0%A4%A.md")).toBeNull();
  });
});
