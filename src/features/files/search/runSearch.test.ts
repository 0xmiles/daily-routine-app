import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeFolder } from "../fs/fakeHandles";
import { MATCH_LIMIT, runSearch, type SearchRequest, type TextCache } from "./runSearch";

const request = (query: string, overrides: Partial<SearchRequest> = {}): SearchRequest => ({
  query,
  caseSensitive: false,
  wholeWord: false,
  regex: false,
  include: "",
  exclude: "",
  ...overrides,
});

const search = (root: Parameters<typeof runSearch>[0], searchRequest: SearchRequest, cache: TextCache = new Map()) =>
  runSearch(root, searchRequest, { signal: new AbortController().signal, cache, onProgress: () => {} });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("runSearch", () => {
  it("groups matches by file in tree order and counts them", async () => {
    const folder = createFakeFolder({
      "b.ts": "const memo = 1;\nmemo++;",
      "a.md": "# Memo",
      "src/x.ts": "nothing here",
      "src/y.ts": "MEMO",
    });
    const outcome = await search(folder.root, request("memo"));
    expect(outcome).toMatchObject({ kind: "done", matchCount: 4, filesScanned: 4, truncated: false });
    if (outcome.kind !== "done") return;
    expect(outcome.files.map((file) => [file.path, file.matches.length])).toEqual([
      ["src/y.ts", 1],
      ["a.md", 1],
      ["b.ts", 2],
    ]);
  });

  it("skips ignored folders, binary and oversized files", async () => {
    const folder = createFakeFolder({
      ".gitignore": "dist/\n",
      "dist/out.js": "memo",
      "node_modules/lib/index.js": "memo",
      "image.bin": new Uint8Array([0x6d, 0x65, 0x6d, 0x6f, 0x00]),
      "big.txt": `memo${"x".repeat(1024 * 1024)}`,
      "keep.ts": "memo",
    });
    const outcome = await search(folder.root, request("memo"));
    expect(outcome.kind === "done" && outcome.files.map((file) => file.path)).toEqual(["keep.ts"]);
  });

  it("applies include and exclude globs", async () => {
    const folder = createFakeFolder({ "a.kt": "memo", "b.ts": "memo", "test/c.kt": "memo" });
    const outcome = await search(folder.root, request("memo", { include: "*.kt", exclude: "test/**" }));
    expect(outcome.kind === "done" && outcome.files.map((file) => file.path)).toEqual(["a.kt"]);
  });

  it("stops at the match limit and says so", async () => {
    const folder = createFakeFolder({ "a.txt": "x\n".repeat(MATCH_LIMIT), "b.txt": "x" });
    const outcome = await search(folder.root, request("x"));
    expect(outcome).toMatchObject({ kind: "done", matchCount: MATCH_LIMIT, truncated: true });
  });

  it("reports a broken regular expression", async () => {
    const folder = createFakeFolder({ "a.txt": "x" });
    expect(await search(folder.root, request("(", { regex: true }))).toMatchObject({ kind: "invalid" });
  });

  it("stops when cancelled", async () => {
    const folder = createFakeFolder({ "a.txt": "x", "b.txt": "x" });
    const controller = new AbortController();
    controller.abort();
    const outcome = await runSearch(folder.root, request("x"), {
      signal: controller.signal,
      cache: new Map(),
      onProgress: () => {},
    });
    expect(outcome).toEqual({ kind: "cancelled" });
  });

  it("reuses text it already read until the file changes", async () => {
    const folder = createFakeFolder({ "a.txt": "memo" });
    const cache: TextCache = new Map();
    const reads = vi.spyOn(File.prototype, "arrayBuffer");
    await search(folder.root, request("memo"), cache);
    await search(folder.root, request("memo"), cache);
    expect(reads).toHaveBeenCalledTimes(1);

    folder.writeExternally("a.txt", "memo memo");
    const outcome = await search(folder.root, request("memo"), cache);
    expect(reads).toHaveBeenCalledTimes(2);
    expect(outcome).toMatchObject({ matchCount: 2 });
  });
});
