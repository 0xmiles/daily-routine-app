"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { cx } from "@/ui/primitives";
import { FileContent } from "./FileContent";
import { fileKindOf } from "./fileKinds";
import { FileTree } from "./FileTree";
import type { RecentFolder } from "./fs/recentFolders";
import type { SearchRequest } from "./search/runSearch";
import { SearchPanel } from "./search/SearchPanel";
import { EMPTY_SEARCH, useFolderSearch, type FolderSearch } from "./search/useFolderSearch";
import { ConflictSheet, UnsavedChangesSheet } from "./sheets";
import { TabBar } from "./TabBar";
import { isDirty, type OpenTab } from "./tabs";
import { useOpenFiles, type OpenFiles } from "./useOpenFiles";
import { useHoldAppLinks, useUnsavedGuard, type UnsavedGuard } from "./useUnsavedGuard";
import styles from "./Workbench.module.css";

export interface WorkbenchProps {
  folder: RecentFolder;
  onCloseFolder(): void;
}

type SidePanel = "tree" | "search";

export function Workbench({ folder, onCloseFolder }: WorkbenchProps) {
  const root = folder.folder;
  const files = useOpenFiles(root, folder.id);
  const guard = useUnsavedGuard(files);
  const search = useSearchRequest(root);
  const side = useSidePanel();
  const leaving = useLeaving(files, guard, onCloseFolder);
  const workbenchRef = useRef<HTMLDivElement>(null);
  useWorkbenchShortcuts(files, leaving.closeTab, side.showSearch);
  useHoldAppLinks(workbenchRef, files.state.tabs.some(isDirty), leaving.navigate);

  return (
    <div className={styles.workbench} ref={workbenchRef}>
      <ExplorerSide folder={folder} files={files} side={side} search={search} onCloseFolder={leaving.closeFolder} />
      <section className={styles.main} aria-label="편집기">
        <TabBar tabs={files.state.tabs} activePath={files.state.activePath} onActivate={files.activate} onClose={leaving.closeTab} />
        {files.active ? <ActiveFile files={files} tab={files.active} root={root} /> : <EmptyState />}
        <p className={cx(styles.notice, files.notice && styles.noticeOn)} role="status" aria-live="polite">
          {files.notice}
        </p>
      </section>
      <WorkbenchSheets files={files} guard={guard} />
    </div>
  );
}

/** Every way out of a tab or the folder goes through the unsaved-changes guard. */
function useLeaving(files: OpenFiles, guard: UnsavedGuard, onCloseFolder: () => void) {
  const router = useRouter();
  const allPaths = () => files.state.tabs.map((tab) => tab.path);
  return {
    closeTab: (path: string) => guard.request([path], () => files.close(path)),
    closeFolder: () => guard.request(allPaths(), onCloseFolder),
    navigate: (href: string) => guard.request(allPaths(), () => router.push(href)),
  };
}

interface SidePanelState {
  panel: SidePanel;
  showTree(): void;
  /** Also focuses the search box, even when the search panel is already showing. */
  showSearch(): void;
  searchFocusKey: number;
}

function useSidePanel(): SidePanelState {
  const [panel, setPanel] = useState<SidePanel>("tree");
  const [searchFocusKey, setSearchFocusKey] = useState(0);
  return {
    panel,
    showTree: () => setPanel("tree"),
    showSearch() {
      setPanel("search");
      setSearchFocusKey((key) => key + 1);
    },
    searchFocusKey,
  };
}

interface ExplorerSideProps {
  folder: RecentFolder;
  files: OpenFiles;
  side: SidePanelState;
  search: FolderSearchState;
  onCloseFolder(): void;
}

function ExplorerSide({ folder, files, side, search, onCloseFolder }: ExplorerSideProps) {
  const [treeRefreshKey, setTreeRefreshKey] = useState(0);
  return (
    <aside className={styles.side} aria-label="탐색기">
      <div className={styles.sideHead}>
        <span className={styles.folderName} title={folder.name}>
          {folder.name}
        </span>
        <SideTabs panel={side.panel} onTree={side.showTree} onSearch={side.showSearch} />
      </div>
      <div className={styles.sideBody}>
        {side.panel === "tree" ? (
          <FileTree root={folder.folder} activePath={files.state.activePath} onOpenFile={files.openFile} refreshKey={treeRefreshKey} />
        ) : (
          <SearchPanel
            request={search.request}
            onRequestChange={search.setRequest}
            state={search.state}
            onCancel={search.cancel}
            onOpenMatch={files.openFile}
            focusKey={side.searchFocusKey}
          />
        )}
      </div>
      <SideFoot onRefresh={side.panel === "tree" ? () => setTreeRefreshKey((key) => key + 1) : null} onCloseFolder={onCloseFolder} />
    </aside>
  );
}

function SideFoot({ onRefresh, onCloseFolder }: { onRefresh: (() => void) | null; onCloseFolder(): void }) {
  return (
    <div className={styles.sideFoot}>
      {onRefresh && (
        <button type="button" className={styles.linkButton} onClick={onRefresh}>
          새로 고침
        </button>
      )}
      <button type="button" className={styles.linkButton} onClick={onCloseFolder}>
        다른 폴더 열기
      </button>
    </div>
  );
}

interface FolderSearchState extends FolderSearch {
  request: SearchRequest;
  setRequest(request: SearchRequest): void;
}

/** Kept by the workbench, not the panel, so the query and results survive a switch to the file tree. */
function useSearchRequest(root: RecentFolder["folder"]): FolderSearchState {
  const [request, setRequest] = useState<SearchRequest>(EMPTY_SEARCH);
  return { ...useFolderSearch(root, request), request, setRequest };
}

function WorkbenchSheets({ files, guard }: { files: OpenFiles; guard: UnsavedGuard }) {
  const overwrite = () => {
    const path = files.conflictPath;
    files.dismissConflict();
    if (path) void files.save(path, true);
  };
  return (
    <>
      <UnsavedChangesSheet paths={guard.pendingPaths} onCancel={guard.cancel} onDiscard={guard.discard} onSave={guard.saveAndLeave} />
      <ConflictSheet
        path={files.conflictPath}
        onCancel={files.dismissConflict}
        onUseDisk={() => files.conflictPath && files.takeDiskVersion(files.conflictPath)}
        onOverwrite={overwrite}
      />
    </>
  );
}

function SideTabs({ panel, onTree, onSearch }: { panel: SidePanel; onTree(): void; onSearch(): void }) {
  return (
    <div className={styles.sideTabs}>
      <button type="button" className={cx(styles.sideTab, panel === "tree" && styles.sideTabOn)} aria-pressed={panel === "tree"} onClick={onTree}>
        파일
      </button>
      <button
        type="button"
        className={cx(styles.sideTab, panel === "search" && styles.sideTabOn)}
        aria-pressed={panel === "search"}
        aria-keyshortcuts="Meta+Shift+F"
        onClick={onSearch}
      >
        검색
      </button>
    </div>
  );
}

function ActiveFile({ files, tab, root }: { files: OpenFiles; tab: OpenTab; root: RecentFolder["folder"] }) {
  const isMarkdown = fileKindOf(tab.path) === "markdown" && tab.content.kind === "text";
  return (
    <>
      <div className={styles.fileHead}>
        <span className={styles.filePath}>{tab.path}</span>
        {isDirty(tab) && (
          <button type="button" className={styles.headButton} aria-keyshortcuts="Meta+S" onClick={() => files.save(tab.path)}>
            저장 <kbd>⌘S</kbd>
          </button>
        )}
        {isMarkdown && (
          <button type="button" className={styles.headButton} aria-keyshortcuts="Meta+E" onClick={() => files.toggleMode(tab.path)}>
            {tab.mode === "view" ? "편집" : "보기"} <kbd>⌘E</kbd>
          </button>
        )}
      </div>
      <div className={styles.content}>
        <FileContent root={root} tab={tab} onEdit={files.edit} onCursorUsed={files.cursorUsed} onOpenFile={files.openFile} />
      </div>
    </>
  );
}

function EmptyState() {
  return (
    <div className={styles.empty}>
      <p>왼쪽에서 파일을 고르세요.</p>
      <dl className={styles.shortcuts}>
        <dt>⌘S</dt>
        <dd>저장</dd>
        <dt>⌥W</dt>
        <dd>탭 닫기</dd>
        <dt>⌘E</dt>
        <dd>마크다운 보기 · 편집</dd>
        <dt>⌘F</dt>
        <dd>파일 안에서 찾기</dd>
        <dt>⌘⇧F</dt>
        <dd>폴더 전체 검색</dd>
      </dl>
    </div>
  );
}

type ShortcutAction = "save" | "closeTab" | "toggleMode" | "showSearch";

/** ⌥W, not ⌘W: Chrome never lets a page take ⌘W. Keys are matched by `code` so Korean input and ⌥ letters work. */
const SHORTCUTS: Array<{ action: ShortcutAction; code: string; mod: boolean; shift: boolean; alt: boolean }> = [
  { action: "save", code: "KeyS", mod: true, shift: false, alt: false },
  { action: "closeTab", code: "KeyW", mod: false, shift: false, alt: true },
  { action: "toggleMode", code: "KeyE", mod: true, shift: false, alt: false },
  { action: "showSearch", code: "KeyF", mod: true, shift: true, alt: false },
];

function shortcutFor(event: KeyboardEvent): ShortcutAction | null {
  const mod = event.metaKey || event.ctrlKey;
  const match = SHORTCUTS.find(
    (shortcut) =>
      shortcut.code === event.code && shortcut.mod === mod && shortcut.shift === event.shiftKey && shortcut.alt === event.altKey,
  );
  return match?.action ?? null;
}

function isDialogOpen(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

function useWorkbenchShortcuts(files: OpenFiles, requestClose: (path: string) => void, showSearch: () => void) {
  const fileActions: Record<Exclude<ShortcutAction, "showSearch">, (path: string) => void> = {
    save: (path) => void files.save(path),
    closeTab: requestClose,
    toggleMode: (path) => fileKindOf(path) === "markdown" && files.toggleMode(path),
  };
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const action = shortcutFor(event);
    if (!action || event.isComposing || isDialogOpen()) return;
    event.preventDefault();
    if (event.repeat) return;
    const path = files.active?.path;
    if (action === "showSearch") showSearch();
    else if (path) fileActions[action](path);
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);
}
