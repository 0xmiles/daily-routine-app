import { decodeUtf8, looksBinary, MAX_SEARCH_BYTES } from "../fileKinds";
import { HIDDEN_NAMES, treeOrder } from "../fs/fileSystem";
import { isNotFound, type DirectoryHandle, type FileHandle } from "../fs/handles";
import { joinPath } from "../paths";
import { buildSearchPattern, findLineMatches, type LineMatch, type PatternOptions } from "./matcher";
import { createPathFilter, type PathFilter } from "./pathFilter";

export interface SearchRequest extends PatternOptions {
  query: string;
  include: string;
  exclude: string;
}

export interface FileMatches {
  path: string;
  matches: LineMatch[];
}

export type SearchOutcome =
  | { kind: "done"; files: FileMatches[]; matchCount: number; filesScanned: number; truncated: boolean }
  | { kind: "invalid"; message: string }
  | { kind: "cancelled" };

/** Text already read, by path; `text` is null for files search skips (binary, too big, not UTF-8). */
export type TextCache = Map<string, { lastModified: number; text: string | null }>;

export interface SearchContext {
  signal: AbortSignal;
  cache: TextCache;
  onProgress(filesScanned: number): void;
}

export const MATCH_LIMIT = 2000;
const PROGRESS_EVERY_FILES = 100;

export async function runSearch(root: DirectoryHandle, request: SearchRequest, context: SearchContext): Promise<SearchOutcome> {
  const pattern = buildSearchPattern(request.query, request);
  if (pattern.kind === "error") return { kind: "invalid", message: pattern.message };
  if (pattern.kind === "empty") return { kind: "done", files: [], matchCount: 0, filesScanned: 0, truncated: false };

  const filter = createPathFilter({ gitignore: await readGitignore(root), include: request.include, exclude: request.exclude });
  const files: FileMatches[] = [];
  let matchCount = 0;
  let filesScanned = 0;

  for await (const { path, handle } of walkFiles(root, "", filter)) {
    if (context.signal.aborted) return { kind: "cancelled" };
    filesScanned += 1;
    if (filesScanned % PROGRESS_EVERY_FILES === 0) context.onProgress(filesScanned);

    const text = await searchableText(path, handle, context.cache);
    if (text === null) continue;
    const matches = findLineMatches(text, pattern.regex, MATCH_LIMIT - matchCount);
    if (matches.length === 0) continue;
    files.push({ path, matches });
    matchCount += matches.length;
    if (matchCount >= MATCH_LIMIT) return { kind: "done", files, matchCount, filesScanned, truncated: true };
  }
  if (context.signal.aborted) return { kind: "cancelled" };
  return { kind: "done", files, matchCount, filesScanned, truncated: false };
}

/** Files in tree order, minus what the filter leaves out. */
async function* walkFiles(
  directory: DirectoryHandle,
  path: string,
  filter: PathFilter,
): AsyncGenerator<{ path: string; handle: FileHandle }> {
  const children: Array<FileHandle | DirectoryHandle> = [];
  for await (const child of directory.values()) {
    if (!HIDDEN_NAMES.has(child.name)) children.push(child);
  }
  children.sort(treeOrder);

  for (const child of children) {
    const childPath = joinPath(path, child.name);
    if (child.kind === "directory") {
      if (!filter.skipsDirectory(childPath)) yield* walkFiles(child, childPath, filter);
    } else if (filter.includesFile(childPath)) {
      yield { path: childPath, handle: child };
    }
  }
}

async function searchableText(path: string, handle: FileHandle, cache: TextCache): Promise<string | null> {
  const file = await handle.getFile().catch((error: unknown) => {
    if (isNotFound(error)) return null;
    throw error;
  });
  if (!file) return null;
  const cached = cache.get(path);
  if (cached && cached.lastModified === file.lastModified) return cached.text;

  const text = await readSearchable(file);
  cache.set(path, { lastModified: file.lastModified, text });
  return text;
}

async function readSearchable(file: File): Promise<string | null> {
  if (file.size > MAX_SEARCH_BYTES) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  return looksBinary(bytes) ? null : decodeUtf8(bytes);
}

async function readGitignore(root: DirectoryHandle): Promise<string> {
  try {
    const file = await (await root.getFileHandle(".gitignore")).getFile();
    return await file.text();
  } catch {
    return "";
  }
}
