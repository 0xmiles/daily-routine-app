import { describe, expect, it } from "vitest";
import { decodeUtf8, fileKindOf, looksBinary } from "./fileKinds";

describe("fileKindOf", () => {
  it("opens markdown in the reading view", () => {
    expect(fileKindOf("README.md")).toBe("markdown");
    expect(fileKindOf("notes.markdown")).toBe("markdown");
  });

  it("shows images as pictures", () => {
    for (const name of ["a.png", "a.JPG", "a.jpeg", "a.gif", "a.webp", "logo.svg"]) {
      expect(fileKindOf(name)).toBe("image");
    }
  });

  it("treats everything else as text", () => {
    expect(fileKindOf("index.ts")).toBe("text");
    expect(fileKindOf("Makefile")).toBe("text");
    expect(fileKindOf(".gitignore")).toBe("text");
  });
});

describe("looksBinary", () => {
  it("spots a NUL byte near the start", () => {
    expect(looksBinary(new Uint8Array([0x50, 0x4b, 0x00, 0x01]))).toBe(true);
  });

  it("accepts plain text", () => {
    expect(looksBinary(new TextEncoder().encode("hello\n한글"))).toBe(false);
  });
});

describe("decodeUtf8", () => {
  it("decodes UTF-8", () => {
    expect(decodeUtf8(new TextEncoder().encode("메모 ✓"))).toBe("메모 ✓");
  });

  it("refuses bytes that are not UTF-8 instead of guessing", () => {
    // "한" in EUC-KR.
    expect(decodeUtf8(new Uint8Array([0xc7, 0xd1]))).toBeNull();
  });
});
