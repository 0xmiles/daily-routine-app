"use client";

import { useSyncExternalStore } from "react";
import { isFileSystemAccessSupported } from "./fs/handles";

const neverChanges = () => () => {};

/** Whether this browser can open local folders (Chromium only). Null until known (server render, hydration). */
export function useFileSystemAccess(): boolean | null {
  return useSyncExternalStore(neverChanges, isFileSystemAccessSupported, () => null);
}
