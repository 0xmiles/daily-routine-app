"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { cx } from "@/ui/primitives";
import { listDirectory, type DirectoryEntry } from "./fs/fileSystem";
import type { DirectoryHandle } from "./fs/handles";
import styles from "./FileTree.module.css";

type Listing = DirectoryEntry[] | "loading" | "error";

export interface FileTreeProps {
  root: DirectoryHandle;
  activePath: string | null;
  onOpenFile(path: string): void;
  /** Changing it re-reads every open folder (the "새로 고침" button). */
  refreshKey: number;
}

/** Folders are read when first expanded. */
export function FileTree({ root, activePath, onOpenFile, refreshKey }: FileTreeProps) {
  const [listings, setListings] = useState<Map<string, Listing>>(new Map());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const openFolders = useEffectEvent(() => ["", ...expanded]);
  // A refresh keeps the old listings on screen until the new ones arrive.
  useEffect(() => {
    let cancelled = false;
    Promise.all(openFolders().map(async (path) => [path, await readListing(root, path)] as const)).then((read) => {
      if (!cancelled) setListings((current) => new Map([...current, ...read]));
    });
    return () => {
      cancelled = true;
    };
  }, [root, refreshKey]);

  const toggle = (path: string) => {
    const next = new Set(expanded);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setExpanded(next);
    if (!next.has(path) || listings.has(path)) return;
    setListings((current) => new Map(current).set(path, "loading"));
    void readListing(root, path).then((listing) => setListings((current) => new Map(current).set(path, listing)));
  };

  return (
    <div className={styles.tree} role="tree" aria-label="파일">
      <Branch path="" depth={0} listings={listings} expanded={expanded} activePath={activePath} onToggle={toggle} onOpenFile={onOpenFile} />
    </div>
  );
}

function readListing(root: DirectoryHandle, path: string): Promise<Listing> {
  return listDirectory(root, path).catch(() => "error" as const);
}

interface BranchProps {
  path: string;
  depth: number;
  listings: Map<string, Listing>;
  expanded: Set<string>;
  activePath: string | null;
  onToggle(path: string): void;
  onOpenFile(path: string): void;
}

function Branch({ path, depth, ...shared }: BranchProps) {
  const listing = shared.listings.get(path);
  const indent = { paddingInlineStart: `${8 + depth * 14}px` };
  if (listing === undefined || listing === "loading") return <p className={styles.status} style={indent}>읽는 중…</p>;
  if (listing === "error") return <p className={styles.status} style={indent}>폴더를 읽지 못했습니다.</p>;
  if (listing.length === 0 && depth > 0) return <p className={styles.status} style={indent}>비어 있음</p>;
  return listing.map((entry) => <TreeRow key={entry.path} entry={entry} depth={depth} {...shared} />);
}

function TreeRow({ entry, depth, ...shared }: Omit<BranchProps, "path"> & { entry: DirectoryEntry }) {
  const isFolder = entry.kind === "directory";
  const open = isFolder && shared.expanded.has(entry.path);
  return (
    <>
      <button
        type="button"
        role="treeitem"
        aria-expanded={isFolder ? open : undefined}
        aria-selected={entry.path === shared.activePath}
        className={cx(styles.row, entry.path === shared.activePath && styles.active)}
        style={{ paddingInlineStart: `${8 + depth * 14}px` }}
        onClick={() => (isFolder ? shared.onToggle(entry.path) : shared.onOpenFile(entry.path))}
        title={entry.path}
      >
        <span className={styles.chevron} aria-hidden="true">
          {isFolder ? (open ? "▾" : "▸") : ""}
        </span>
        <span className={cx(styles.name, isFolder && styles.folder)}>{entry.name}</span>
      </button>
      {open && <Branch path={entry.path} depth={depth + 1} {...shared} />}
    </>
  );
}
