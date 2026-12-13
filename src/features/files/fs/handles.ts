// The File System Access API surface this feature uses. Real browser handles
// satisfy these at runtime; tests use the in-memory ones in ./fakeHandles.
// TypeScript's DOM types lack the picker and permission calls, and type
// directory entries loosely, so the browser objects are cast once, here.

export interface WritableFile {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

export interface FileHandle {
  readonly kind: "file";
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<WritableFile>;
}

export interface DirectoryHandle {
  readonly kind: "directory";
  readonly name: string;
  values(): AsyncIterable<FileHandle | DirectoryHandle>;
  getDirectoryHandle(name: string): Promise<DirectoryHandle>;
  getFileHandle(name: string): Promise<FileHandle>;
}

type PermissionMode = { mode: "readwrite" };

/** A folder the person picked: it can be stored in IndexedDB and asked for access again. */
export interface PickedFolder extends DirectoryHandle {
  queryPermission(descriptor: PermissionMode): Promise<PermissionState>;
  requestPermission(descriptor: PermissionMode): Promise<PermissionState>;
  isSameEntry(other: PickedFolder): Promise<boolean>;
}

interface DirectoryPickerWindow {
  showDirectoryPicker(options: { mode: "readwrite"; id?: string }): Promise<unknown>;
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

/** Opens the system folder picker. Null when the person cancels it. */
export async function pickFolder(): Promise<PickedFolder | null> {
  try {
    const handle = await (window as unknown as DirectoryPickerWindow).showDirectoryPicker({ mode: "readwrite", id: "files" });
    return handle as PickedFolder;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return null;
    throw error;
  }
}

/** Must run inside a click: browsers only show the permission prompt for a user gesture. */
export async function ensureReadWrite(folder: PickedFolder): Promise<boolean> {
  const descriptor: PermissionMode = { mode: "readwrite" };
  if ((await folder.queryPermission(descriptor)) === "granted") return true;
  return (await folder.requestPermission(descriptor)) === "granted";
}

export function isNotFound(error: unknown): boolean {
  return error instanceof DOMException && (error.name === "NotFoundError" || error.name === "TypeMismatchError");
}
