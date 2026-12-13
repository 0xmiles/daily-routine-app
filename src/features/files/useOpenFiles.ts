"use client";

import { useEffect, useEffectEvent, useReducer, useRef, useState, type Dispatch } from "react";
import { readPref, writePref } from "@/features/shell/prefs";
import { lastModifiedAt, readFileAt, writeTextFile } from "./fs/fileSystem";
import type { DirectoryHandle } from "./fs/handles";
import { baseName } from "./paths";
import { activeTab, initialTabs, isDirty, tabsReducer, type OpenTab, type TabsAction, type TabsState } from "./tabs";

interface RememberedTabs {
  paths: string[];
  activePath: string | null;
}

const NOTICE_MS = 4000;

export interface OpenFiles {
  state: TabsState;
  active: OpenTab | undefined;
  notice: string | null;
  /** A save stopped because the file changed on disk; the person picks a version. */
  conflictPath: string | null;
  openFile(path: string, line?: number): Promise<void>;
  activate(path: string): void;
  close(path: string): void;
  edit(path: string, text: string): void;
  save(path: string, overwrite?: boolean): Promise<boolean>;
  takeDiskVersion(path: string): Promise<void>;
  dismissConflict(): void;
  toggleMode(path: string): void;
  cursorUsed(path: string): void;
}

/** Open tabs for one folder: reading, saving, remembering them and following changes on disk. */
export function useOpenFiles(root: DirectoryHandle, folderId: string): OpenFiles {
  const [state, dispatch] = useReducer(tabsReducer, initialTabs);
  const [notice, setNotice] = useState<string | null>(null);
  const saving = useSaving(root, state, dispatch, setNotice);

  const openFile = async (path: string, line?: number) => {
    const alreadyOpen = state.tabs.some((tab) => tab.path === path);
    dispatch({ type: "open", path, line });
    if (!alreadyOpen) dispatch({ type: "loaded", path, result: await readFileAt(root, path) });
  };

  useNoticeTimeout(notice, setNotice);
  useRememberedTabs(folderId, state, openFile, (path) => dispatch({ type: "activate", path }));
  useFollowDiskChanges(root, state, (path, result) => dispatch({ type: "reloaded", path, result }));
  useUnsavedWarning(state.tabs.some(isDirty));

  return { state, active: activeTab(state), notice, openFile, ...saving, ...tabActions(dispatch) };
}

type Saving = Pick<OpenFiles, "save" | "conflictPath" | "dismissConflict" | "takeDiskVersion">;

function useSaving(root: DirectoryHandle, state: TabsState, dispatch: Dispatch<TabsAction>, setNotice: (notice: string) => void): Saving {
  const [conflictPath, setConflictPath] = useState<string | null>(null);
  // A second save before the first lands would compare against the old lastModified and see a conflict.
  const savingPaths = useRef(new Set<string>());

  const save = async (path: string, overwrite = false) => {
    if (savingPaths.current.has(path)) return false;
    savingPaths.current.add(path);
    try {
      return await saveTab(root, state.tabs.find((item) => item.path === path), {
        overwrite,
        onSaved: (text, lastModified) => dispatch({ type: "saved", path, text, lastModified }),
        onConflict: () => setConflictPath(path),
        onNotice: setNotice,
      });
    } finally {
      savingPaths.current.delete(path);
    }
  };

  const takeDiskVersion = async (path: string) => {
    setConflictPath(null);
    dispatch({ type: "loaded", path, result: await readFileAt(root, path) });
  };

  return { save, conflictPath, dismissConflict: () => setConflictPath(null), takeDiskVersion };
}

function tabActions(dispatch: Dispatch<TabsAction>): Pick<OpenFiles, "activate" | "close" | "edit" | "toggleMode" | "cursorUsed"> {
  return {
    activate: (path) => dispatch({ type: "activate", path }),
    close: (path) => dispatch({ type: "close", path }),
    edit: (path, text) => dispatch({ type: "edit", path, text }),
    toggleMode: (path) => dispatch({ type: "toggleMode", path }),
    cursorUsed: (path) => dispatch({ type: "cursorUsed", path }),
  };
}

interface SaveOptions {
  overwrite: boolean;
  onSaved(text: string, lastModified: number): void;
  onConflict(): void;
  onNotice(notice: string): void;
}

/** True only when the text reached the disk. */
async function saveTab(root: DirectoryHandle, tab: OpenTab | undefined, options: SaveOptions): Promise<boolean> {
  if (!tab || tab.content.kind !== "text") return false;
  const { text, lastModified } = tab.content;
  const name = baseName(tab.path);
  try {
    const result = await writeTextFile(root, tab.path, text, { expectedLastModified: lastModified, overwrite: options.overwrite });
    if (result.kind === "saved") options.onSaved(text, result.lastModified);
    if (result.kind === "conflict") options.onConflict();
    if (result.kind === "missing") options.onNotice(`${name}: 디스크에서 삭제된 파일입니다.`);
    return result.kind === "saved";
  } catch (error) {
    options.onNotice(`${name}을(를) 저장하지 못했습니다. ${error instanceof Error ? error.message : ""}`.trim());
    return false;
  }
}

function useNoticeTimeout(notice: string | null, setNotice: (notice: string | null) => void) {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice, setNotice]);
}

/** Reopens the folder's tabs from last time, and keeps the list up to date. */
function useRememberedTabs(
  folderId: string,
  state: TabsState,
  openFile: (path: string) => Promise<void>,
  activate: (path: string) => void,
) {
  const key = `files:tabs:${folderId}`;
  const restore = useEffectEvent(async () => {
    const remembered = readPref<RememberedTabs | null>(key, null);
    if (!remembered) return;
    for (const path of remembered.paths) await openFile(path);
    if (remembered.activePath) activate(remembered.activePath);
  });
  useEffect(() => {
    restore();
  }, []);

  const paths = state.tabs.map((tab) => tab.path).join("\n");
  useEffect(() => {
    writePref(key, { paths: paths ? paths.split("\n") : [], activePath: state.activePath } satisfies RememberedTabs);
  }, [key, paths, state.activePath]);
}

/** When the window comes back into focus, clean tabs take whatever another program wrote. */
function useFollowDiskChanges(
  root: DirectoryHandle,
  state: TabsState,
  onReloaded: (path: string, result: Awaited<ReturnType<typeof readFileAt>>) => void,
) {
  const checkDisk = useEffectEvent(async () => {
    for (const tab of state.tabs) {
      if (tab.content.kind !== "text" || isDirty(tab)) continue;
      const onDisk = await lastModifiedAt(root, tab.path);
      if (onDisk !== null && onDisk !== tab.content.lastModified) onReloaded(tab.path, await readFileAt(root, tab.path));
    }
  });
  useEffect(() => {
    const onFocus = () => void checkDisk();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
}

function useUnsavedWarning(hasUnsaved: boolean) {
  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);
}
