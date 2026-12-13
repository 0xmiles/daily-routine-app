"use client";

import { useEffect, useState } from "react";
import { Button } from "@/ui/primitives";
import { ensureReadWrite, pickFolder, type PickedFolder } from "./fs/handles";
import { forgetFolder, loadRecentFolders, rememberFolder, type RecentFolder } from "./fs/recentFolders";
import { useFileSystemAccess } from "./useFileSystemAccess";
import { Workbench } from "./Workbench";
import styles from "./FilesPage.module.css";

export function FilesPage() {
  const supported = useFileSystemAccess();
  const [openFolder, setOpenFolder] = useState<RecentFolder | null>(null);
  if (supported === null) return null;
  if (!supported) return <UnsupportedBrowser />;
  if (openFolder) return <Workbench key={openFolder.id} folder={openFolder} onCloseFolder={() => setOpenFolder(null)} />;
  return <FolderPicker onOpen={setOpenFolder} />;
}

function UnsupportedBrowser() {
  return (
    <div className={styles.center}>
      <h1 className={styles.title}>이 브라우저에서는 폴더를 열 수 없어요</h1>
      <p className={styles.text}>맥의 Chrome, Edge, Arc에서 열어 주세요. Safari와 아이폰은 로컬 폴더 열기를 지원하지 않습니다.</p>
    </div>
  );
}

function FolderPicker({ onOpen }: { onOpen(folder: RecentFolder): void }) {
  const { recent, message, openNew, reopen } = useFolderOpening(onOpen);
  const [last, ...older] = recent;
  return (
    <div className={styles.center}>
      <h1 className={styles.title}>로컬 폴더 열기</h1>
      <p className={styles.text}>맥에 있는 폴더를 열어 코드와 마크다운을 보고 고칩니다. 파일은 이 브라우저 밖으로 나가지 않습니다.</p>
      <div className={styles.actions}>
        {last && <Button onClick={() => reopen(last)}>‘{last.name}’ 다시 열기</Button>}
        <Button variant={last ? "outline" : "ink"} onClick={openNew}>
          폴더 열기
        </Button>
      </div>
      {message && (
        <p className={styles.message} role="alert">
          {message}
        </p>
      )}
      {older.length > 0 && <RecentList folders={older} onOpen={reopen} />}
    </div>
  );
}

interface FolderOpening {
  recent: RecentFolder[];
  message: string | null;
  openNew(): Promise<void>;
  reopen(folder: RecentFolder): Promise<void>;
}

function useFolderOpening(onOpen: (folder: RecentFolder) => void): FolderOpening {
  const [recent, setRecent] = useState<RecentFolder[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadRecentFolders().then((folders) => !cancelled && setRecent(folders));
    return () => {
      cancelled = true;
    };
  }, []);

  const openNew = async () => {
    setMessage(null);
    const picked = await pickFolder().catch(() => null);
    if (picked) onOpen(await rememberFolder(picked));
  };

  const reopen = async (item: RecentFolder) => {
    setMessage(null);
    const problem = await reopenProblem(item.folder);
    if (problem === "denied") return setMessage("권한이 없어 폴더를 열 수 없습니다. 다시 열기를 누르고 허용해 주세요.");
    if (problem === "gone") {
      await forgetFolder(item.id);
      setRecent((current) => current.filter((folder) => folder.id !== item.id));
      return setMessage(`‘${item.name}’ 폴더를 찾을 수 없어 최근 목록에서 뺐습니다.`);
    }
    onOpen(await rememberFolder(item.folder));
  };

  return { recent, message, openNew, reopen };
}

function RecentList({ folders, onOpen }: { folders: RecentFolder[]; onOpen(folder: RecentFolder): void }) {
  return (
    <section className={styles.recent} aria-label="최근 폴더">
      <h2 className={styles.recentTitle}>최근 폴더</h2>
      <ul className={styles.recentList}>
        {folders.map((folder) => (
          <li key={folder.id}>
            <button type="button" className={styles.recentItem} onClick={() => onOpen(folder)}>
              {folder.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Runs inside the click, so the browser may show its permission prompt. */
async function reopenProblem(folder: PickedFolder): Promise<"denied" | "gone" | null> {
  const granted = await ensureReadWrite(folder).catch(() => false);
  if (!granted) return "denied";
  try {
    for await (const entry of folder.values()) {
      void entry;
      break;
    }
    return null;
  } catch {
    return "gone";
  }
}
