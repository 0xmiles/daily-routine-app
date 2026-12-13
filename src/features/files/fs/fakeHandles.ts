import type { DirectoryHandle, FileHandle, WritableFile } from "./handles";

// In-memory folder for tests. Paths are "/"-separated from the root; a key
// ending in "/" makes an empty folder. Every write, ours or "external", moves
// the file's lastModified forward, as a real disk would.

export interface FakeFolder {
  root: DirectoryHandle;
  read(path: string): string | undefined;
  lastModified(path: string): number | undefined;
  /** A change made by another program. */
  writeExternally(path: string, content: string | Uint8Array): void;
  remove(path: string): void;
  /** How many times each file's contents were read. */
  readCount(path: string): number;
}

interface StoredFile {
  bytes: Uint8Array;
  lastModified: number;
  reads: number;
}

export function createFakeFolder(entries: Record<string, string | Uint8Array>, name = "project"): FakeFolder {
  const files = new Map<string, StoredFile>();
  const folders = new Set<string>([""]);
  let clock = 1_000;

  const store = (path: string, content: string | Uint8Array) => {
    clock += 1;
    const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
    files.set(path, { bytes, lastModified: clock, reads: files.get(path)?.reads ?? 0 });
    addParentFolders(folders, path);
  };

  for (const [path, content] of Object.entries(entries)) {
    if (path.endsWith("/")) addParentFolders(folders, `${path}x`);
    else store(path, content);
  }

  const context: FakeContext = { files, folders, store };
  return {
    root: fakeDirectory(context, "", name),
    read: (path) => {
      const file = files.get(path);
      return file && new TextDecoder().decode(file.bytes);
    },
    lastModified: (path) => files.get(path)?.lastModified,
    writeExternally: store,
    remove: (path) => files.delete(path),
    readCount: (path) => files.get(path)?.reads ?? 0,
  };
}

interface FakeContext {
  files: Map<string, StoredFile>;
  folders: Set<string>;
  store(path: string, content: string | Uint8Array): void;
}

function addParentFolders(folders: Set<string>, filePath: string) {
  const parts = filePath.split("/").slice(0, -1);
  parts.forEach((_, index) => folders.add(parts.slice(0, index + 1).join("/")));
}

function childPath(directory: string, name: string): string {
  return directory ? `${directory}/${name}` : name;
}

function notFound(path: string): DOMException {
  return new DOMException(`${path} not found`, "NotFoundError");
}

function fakeDirectory(context: FakeContext, path: string, name: string): DirectoryHandle {
  return {
    kind: "directory",
    name,
    async *values() {
      const prefix = path ? `${path}/` : "";
      for (const folder of context.folders) {
        if (folder && folder.startsWith(prefix) && !folder.slice(prefix.length).includes("/")) {
          yield fakeDirectory(context, folder, folder.slice(prefix.length));
        }
      }
      for (const filePath of context.files.keys()) {
        if (filePath.startsWith(prefix) && !filePath.slice(prefix.length).includes("/")) {
          yield fakeFile(context, filePath);
        }
      }
    },
    async getDirectoryHandle(child) {
      const target = childPath(path, child);
      if (!context.folders.has(target)) throw notFound(target);
      return fakeDirectory(context, target, child);
    },
    async getFileHandle(child) {
      const target = childPath(path, child);
      if (!context.files.has(target)) throw notFound(target);
      return fakeFile(context, target);
    },
  };
}

function fakeFile(context: FakeContext, path: string): FileHandle {
  const name = path.slice(path.lastIndexOf("/") + 1);
  return {
    kind: "file",
    name,
    async getFile() {
      const stored = context.files.get(path);
      if (!stored) throw notFound(path);
      stored.reads += 1;
      return new File([stored.bytes as BlobPart], name, { lastModified: stored.lastModified });
    },
    async createWritable(): Promise<WritableFile> {
      if (!context.files.has(path)) throw notFound(path);
      let written = "";
      return {
        async write(data) {
          written += data;
        },
        async close() {
          context.store(path, written);
        },
      };
    },
  };
}
