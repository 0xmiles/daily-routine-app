import { describe, expect, it, vi } from "vitest";
import { createFakeFolder } from "./fakeHandles";
import { fileAt, lastModifiedAt, listDirectory, readFileAt, writeTextFile } from "./fileSystem";

describe("listDirectory", () => {
  it("lists folders first, then files, each by name, without .git", async () => {
    const folder = createFakeFolder({
      "b.md": "",
      "A.ts": "",
      "src/index.ts": "",
      ".git/HEAD": "ref",
      "docs/": "",
    });
    const entries = await listDirectory(folder.root, "");
    expect(entries.map((entry) => `${entry.kind}:${entry.path}`)).toEqual([
      "directory:docs",
      "directory:src",
      "file:A.ts",
      "file:b.md",
    ]);
  });

  it("lists a nested folder with full paths", async () => {
    const folder = createFakeFolder({ "src/app/page.tsx": "", "src/main.ts": "" });
    const entries = await listDirectory(folder.root, "src");
    expect(entries.map((entry) => entry.path)).toEqual(["src/app", "src/main.ts"]);
  });
});

describe("readFileAt", () => {
  it("reads UTF-8 text with its modification time", async () => {
    const folder = createFakeFolder({ "docs/a.md": "# 안녕" });
    const result = await readFileAt(folder.root, "docs/a.md");
    expect(result).toEqual({ kind: "text", text: "# 안녕", lastModified: folder.lastModified("docs/a.md") });
  });

  it("hands images over as files", async () => {
    const folder = createFakeFolder({ "logo.png": new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00]) });
    const result = await readFileAt(folder.root, "logo.png");
    expect(result.kind).toBe("image");
  });

  it("refuses binary, non-UTF-8 and oversized files", async () => {
    const folder = createFakeFolder({
      "app.bin": new Uint8Array([1, 0, 2]),
      "euc-kr.txt": new Uint8Array([0xc7, 0xd1]),
      "huge.log": new Uint8Array(5 * 1024 * 1024 + 1).fill(0x61),
    });
    expect(await readFileAt(folder.root, "app.bin")).toEqual({ kind: "unsupported", reason: "binary" });
    expect(await readFileAt(folder.root, "euc-kr.txt")).toEqual({ kind: "unsupported", reason: "not-utf8" });
    expect(await readFileAt(folder.root, "huge.log")).toEqual({ kind: "unsupported", reason: "too-large" });
  });

  it("reports a file the browser refuses to read instead of throwing", async () => {
    const folder = createFakeFolder({ "locked.txt": "secret" });
    const handle = await fileAt(folder.root, "locked.txt");
    vi.spyOn(handle, "getFile").mockRejectedValue(new DOMException("locked", "NotReadableError"));
    vi.spyOn(folder.root, "getFileHandle").mockResolvedValue(handle);
    expect(await readFileAt(folder.root, "locked.txt")).toEqual({ kind: "unsupported", reason: "unreadable" });
    expect(await lastModifiedAt(folder.root, "locked.txt")).toBeNull();
  });

  it("reports files that are gone", async () => {
    const folder = createFakeFolder({ "a.md": "" });
    expect(await readFileAt(folder.root, "missing.md")).toEqual({ kind: "missing" });
    expect(await readFileAt(folder.root, "nope/a.md")).toEqual({ kind: "missing" });
  });
});

describe("writeTextFile", () => {
  it("saves when nobody else changed the file", async () => {
    const folder = createFakeFolder({ "a.md": "old" });
    const before = folder.lastModified("a.md")!;
    const result = await writeTextFile(folder.root, "a.md", "new", { expectedLastModified: before });
    expect(folder.read("a.md")).toBe("new");
    expect(result).toEqual({ kind: "saved", lastModified: folder.lastModified("a.md") });
  });

  it("stops when another program changed the file since it was opened", async () => {
    const folder = createFakeFolder({ "a.md": "old" });
    const opened = folder.lastModified("a.md")!;
    folder.writeExternally("a.md", "theirs");
    const result = await writeTextFile(folder.root, "a.md", "mine", { expectedLastModified: opened });
    expect(result).toEqual({ kind: "conflict", diskLastModified: folder.lastModified("a.md") });
    expect(folder.read("a.md")).toBe("theirs");
  });

  it("overwrites on purpose", async () => {
    const folder = createFakeFolder({ "a.md": "old" });
    const opened = folder.lastModified("a.md")!;
    folder.writeExternally("a.md", "theirs");
    const result = await writeTextFile(folder.root, "a.md", "mine", { expectedLastModified: opened, overwrite: true });
    expect(result.kind).toBe("saved");
    expect(folder.read("a.md")).toBe("mine");
  });

  it("reports a file deleted from disk", async () => {
    const folder = createFakeFolder({ "a.md": "old" });
    const opened = folder.lastModified("a.md")!;
    folder.remove("a.md");
    expect(await writeTextFile(folder.root, "a.md", "mine", { expectedLastModified: opened })).toEqual({ kind: "missing" });
  });
});
