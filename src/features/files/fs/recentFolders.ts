import type { PickedFolder } from "./handles";

// Folder handles survive a reload only in IndexedDB (localStorage cannot hold
// them). Each stays usable until its folder is moved or deleted; access must be
// granted again after a reload (see ensureReadWrite).

export interface RecentFolder {
  id: string;
  name: string;
  folder: PickedFolder;
  openedAt: number;
}

const DATABASE_NAME = "daily-files";
const STORE_NAME = "recentFolders";
export const MAX_RECENT_FOLDERS = 5;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = run(transaction.objectStore(STORE_NAME));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

/** Most recently opened first. Empty when IndexedDB is unavailable. */
export async function loadRecentFolders(): Promise<RecentFolder[]> {
  try {
    const all = await withStore<RecentFolder[]>("readonly", (store) => store.getAll());
    return all.sort((a, b) => b.openedAt - a.openedAt);
  } catch {
    return [];
  }
}

/** Puts the folder at the top of the list, replacing an earlier entry for the same folder. */
export async function rememberFolder(folder: PickedFolder): Promise<RecentFolder> {
  const recent = await loadRecentFolders();
  const existing = await findSameFolder(recent, folder);
  const entry: RecentFolder = { id: existing?.id ?? crypto.randomUUID(), name: folder.name, folder, openedAt: Date.now() };
  const overflow = recent.filter((item) => item.id !== entry.id).slice(MAX_RECENT_FOLDERS - 1);
  try {
    await withStore("readwrite", (store) => store.put(entry));
    for (const item of overflow) await forgetFolder(item.id);
  } catch {
    // The folder still opens; it just won't be offered after a reload.
  }
  return entry;
}

export async function forgetFolder(id: string): Promise<void> {
  try {
    await withStore("readwrite", (store) => store.delete(id));
  } catch {
    // Nothing to clean up if storage is unavailable.
  }
}

async function findSameFolder(recent: RecentFolder[], folder: PickedFolder): Promise<RecentFolder | undefined> {
  for (const item of recent) {
    if (await item.folder.isSameEntry(folder).catch(() => false)) return item;
  }
  return undefined;
}
