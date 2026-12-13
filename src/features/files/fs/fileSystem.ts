import { decodeUtf8, fileKindOf, looksBinary, MAX_OPEN_BYTES } from "../fileKinds";
import { joinPath } from "../paths";
import { isNotFound, type DirectoryHandle, type FileHandle } from "./handles";

export interface DirectoryEntry {
  name: string;
  path: string;
  kind: "file" | "directory";
}

/** "unreadable": the browser refused to read it (permission, lock); retried on the next open. */
export type UnsupportedReason = "binary" | "too-large" | "not-utf8" | "unreadable";

export type ReadResult =
  | { kind: "text"; text: string; lastModified: number }
  | { kind: "image"; file: File }
  | { kind: "unsupported"; reason: UnsupportedReason }
  | { kind: "missing" };

export type WriteResult =
  | { kind: "saved"; lastModified: number }
  | { kind: "conflict"; diskLastModified: number }
  | { kind: "missing" };

export interface WriteOptions {
  /** The file's lastModified when its text was read; a different value on disk means someone else changed it. */
  expectedLastModified: number;
  /** Write even if the file changed on disk. */
  overwrite?: boolean;
}

/** Never shown in the tree or searched: git's own storage. */
export const HIDDEN_NAMES: ReadonlySet<string> = new Set([".git"]);

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Folders first, then files, each by name ("file2" before "file10"). */
export function treeOrder(a: { kind: string; name: string }, b: { kind: string; name: string }): number {
  if (a.kind !== b.kind) return a.kind === "directory" ? -1 : 1;
  return byName.compare(a.name, b.name);
}

/** The folder's entries in tree order, without hidden ones. */
export async function listDirectory(root: DirectoryHandle, path: string): Promise<DirectoryEntry[]> {
  const directory = await directoryAt(root, path);
  const entries: DirectoryEntry[] = [];
  for await (const handle of directory.values()) {
    if (HIDDEN_NAMES.has(handle.name)) continue;
    entries.push({ name: handle.name, path: joinPath(path, handle.name), kind: handle.kind });
  }
  return entries.sort(treeOrder);
}

export async function directoryAt(root: DirectoryHandle, path: string): Promise<DirectoryHandle> {
  let directory = root;
  for (const name of path.split("/").filter(Boolean)) {
    directory = await directory.getDirectoryHandle(name);
  }
  return directory;
}

export async function fileAt(root: DirectoryHandle, path: string): Promise<FileHandle> {
  const slash = path.lastIndexOf("/");
  const directory = await directoryAt(root, slash === -1 ? "" : path.slice(0, slash));
  return directory.getFileHandle(path.slice(slash + 1));
}

export async function readFileAt(root: DirectoryHandle, path: string): Promise<ReadResult> {
  try {
    return await readFileOrThrow(root, path);
  } catch {
    return { kind: "unsupported", reason: "unreadable" };
  }
}

async function readFileOrThrow(root: DirectoryHandle, path: string): Promise<ReadResult> {
  const file = await getFileOrNull(root, path);
  if (!file) return { kind: "missing" };
  if (fileKindOf(file.name) === "image") return { kind: "image", file };
  if (file.size > MAX_OPEN_BYTES) return { kind: "unsupported", reason: "too-large" };

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (looksBinary(bytes)) return { kind: "unsupported", reason: "binary" };
  const text = decodeUtf8(bytes);
  if (text === null) return { kind: "unsupported", reason: "not-utf8" };
  return { kind: "text", text, lastModified: file.lastModified };
}

/** The file's current lastModified, or null if it is gone or cannot be read. */
export async function lastModifiedAt(root: DirectoryHandle, path: string): Promise<number | null> {
  const file = await getFileOrNull(root, path).catch(() => null);
  return file ? file.lastModified : null;
}

export async function writeTextFile(
  root: DirectoryHandle,
  path: string,
  text: string,
  options: WriteOptions,
): Promise<WriteResult> {
  const handle = await getHandleOrNull(root, path);
  const onDisk = handle && (await fileOfHandle(handle));
  if (!handle || !onDisk) return { kind: "missing" };
  if (!options.overwrite && onDisk.lastModified !== options.expectedLastModified) {
    return { kind: "conflict", diskLastModified: onDisk.lastModified };
  }

  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
  return { kind: "saved", lastModified: (await handle.getFile()).lastModified };
}

async function getHandleOrNull(root: DirectoryHandle, path: string): Promise<FileHandle | null> {
  try {
    return await fileAt(root, path);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

async function getFileOrNull(root: DirectoryHandle, path: string): Promise<File | null> {
  const handle = await getHandleOrNull(root, path);
  return handle && fileOfHandle(handle);
}

async function fileOfHandle(handle: FileHandle): Promise<File | null> {
  try {
    return await handle.getFile();
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}
