"use client";

import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import { isDirty } from "./tabs";
import type { OpenFiles } from "./useOpenFiles";

interface LeaveRequest {
  /** The tabs with unsaved edits that leaving would lose. */
  paths: string[];
  leave(): void;
}

export interface UnsavedGuard {
  /** Shown in the unsaved-changes sheet; empty when nothing is waiting. */
  pendingPaths: string[];
  /** Leaves at once when none of `paths` has unsaved edits, otherwise asks first. */
  request(paths: string[], leave: () => void): void;
  cancel(): void;
  discard(): void;
  saveAndLeave(): Promise<void>;
}

export function useUnsavedGuard(files: OpenFiles): UnsavedGuard {
  const [pending, setPending] = useState<LeaveRequest | null>(null);
  return {
    pendingPaths: pending?.paths ?? [],
    request(paths, leave) {
      const dirtyPaths = files.state.tabs.filter((tab) => paths.includes(tab.path) && isDirty(tab)).map((tab) => tab.path);
      if (dirtyPaths.length === 0) leave();
      else setPending({ paths: dirtyPaths, leave });
    },
    cancel: () => setPending(null),
    discard() {
      pending?.leave();
      setPending(null);
    },
    async saveAndLeave() {
      setPending(null);
      if (pending && (await saveAll(files, pending.paths))) pending.leave();
    },
  };
}

async function saveAll(files: OpenFiles, paths: string[]): Promise<boolean> {
  for (const path of paths) {
    if (!(await files.save(path))) return false;
  }
  return true;
}

/**
 * App navigation unmounts this page without a beforeunload, so while edits are
 * unsaved a click on a link outside the workbench (the menu) is held back and
 * handed to `onLeave` instead. Runs in the capture phase, before next/link sees it.
 */
export function useHoldAppLinks(workbenchRef: RefObject<HTMLElement | null>, hasUnsaved: boolean, onLeave: (href: string) => void) {
  const onClick = useEffectEvent((event: MouseEvent) => {
    if (!hasUnsaved || !isPlainClick(event)) return;
    const link = appLinkOutside(event.target, workbenchRef.current);
    if (!link) return;
    event.preventDefault();
    event.stopPropagation();
    onLeave(link.pathname + link.search + link.hash);
  });

  useEffect(() => {
    const listener = (event: MouseEvent) => onClick(event);
    document.addEventListener("click", listener, true);
    return () => document.removeEventListener("click", listener, true);
  }, []);
}

/** A click that would follow the link in this tab; modifier clicks open a new tab and lose nothing. */
function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function appLinkOutside(target: EventTarget | null, workbench: HTMLElement | null): HTMLAnchorElement | null {
  const link = target instanceof Element ? target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement) || workbench?.contains(link)) return null;
  return link.target !== "_blank" && link.origin === window.location.origin ? link : null;
}
