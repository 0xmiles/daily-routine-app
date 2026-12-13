"use client";

import { useEffect, useState } from "react";
import { CodeEditor } from "./editor/CodeEditor";
import { fileKindOf } from "./fileKinds";
import type { DirectoryHandle } from "./fs/handles";
import { MarkdownView } from "./markdown/MarkdownView";
import type { OpenTab } from "./tabs";
import styles from "./Workbench.module.css";

export interface FileContentProps {
  root: DirectoryHandle;
  tab: OpenTab;
  onEdit(path: string, text: string): void;
  onCursorUsed(path: string): void;
  onOpenFile(path: string): void;
}

const UNSUPPORTED_MESSAGES = {
  binary: "텍스트가 아닌 파일이라 열 수 없습니다.",
  "too-large": "5MB가 넘는 파일은 열지 않습니다.",
  "not-utf8": "UTF-8이 아닌 파일이라 열 수 없습니다. 잘못 읽은 채 저장하면 파일이 망가질 수 있습니다.",
  missing: "디스크에서 찾을 수 없는 파일입니다.",
  unreadable: "파일을 읽지 못했습니다. 권한이나 다른 프로그램의 잠금을 확인한 뒤 탭을 닫고 다시 열어 주세요.",
} as const;

export function FileContent({ root, tab, onEdit, onCursorUsed, onOpenFile }: FileContentProps) {
  const { content } = tab;
  switch (content.kind) {
    case "loading":
      return <p className={styles.message}>불러오는 중…</p>;
    case "unsupported":
      return <p className={styles.message}>{UNSUPPORTED_MESSAGES[content.reason]}</p>;
    case "image":
      return <ImagePreview file={content.file} />;
    case "text":
      if (fileKindOf(tab.path) === "markdown" && tab.mode === "view") {
        return <MarkdownView root={root} path={tab.path} source={content.text} onOpenFile={onOpenFile} />;
      }
      return (
        <CodeEditor
          key={tab.path}
          path={tab.path}
          text={content.text}
          onChange={(text) => onEdit(tab.path, text)}
          cursorLine={tab.cursorLine}
          onCursorUsed={() => onCursorUsed(tab.path)}
        />
      );
  }
}

/** Shown with <img> only, so scripts inside an SVG never run. */
function ImagePreview({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    // The blob URL must exist before it can be shown; it is released on unmount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  if (!url) return null;
  return (
    <div className={styles.imagePreview}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, next/image cannot load it */}
      <img src={url} alt={file.name} />
    </div>
  );
}
