import { extensionOf } from "./paths";

export type FileKind = "markdown" | "image" | "text";

/** Larger files are not opened in a tab. */
export const MAX_OPEN_BYTES = 5 * 1024 * 1024;
/** Larger files are skipped by folder search. */
export const MAX_SEARCH_BYTES = 1024 * 1024;

const MARKDOWN_EXTENSIONS = new Set(["md", "markdown"]);
const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg"]);
/** git's own heuristic: a NUL byte in the first 8000 bytes means binary. */
const BINARY_SNIFF_BYTES = 8000;

export function fileKindOf(name: string): FileKind {
  const extension = extensionOf(name);
  if (MARKDOWN_EXTENSIONS.has(extension)) return "markdown";
  if (IMAGE_EXTENSIONS.has(extension)) return "image";
  return "text";
}

export function looksBinary(bytes: Uint8Array): boolean {
  const end = Math.min(bytes.length, BINARY_SNIFF_BYTES);
  for (let index = 0; index < end; index++) {
    if (bytes[index] === 0) return true;
  }
  return false;
}

const strictUtf8 = new TextDecoder("utf-8", { fatal: true });

/** Null when the bytes are not valid UTF-8: saving a wrong guess would corrupt the file. */
export function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    return strictUtf8.decode(bytes);
  } catch {
    return null;
  }
}
