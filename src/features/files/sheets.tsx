"use client";

import { Button, Sheet } from "@/ui/primitives";
import { baseName } from "./paths";
import styles from "./sheets.module.css";

export interface UnsavedChangesSheetProps {
  /** The tabs whose edits would be lost; empty hides the sheet. */
  paths: string[];
  onSave(): void;
  onDiscard(): void;
  onCancel(): void;
}

export function UnsavedChangesSheet({ paths, onSave, onDiscard, onCancel }: UnsavedChangesSheetProps) {
  const subject = paths.length === 1 ? baseName(paths[0]) : `파일 ${paths.length}개`;
  return (
    <Sheet open={paths.length > 0} onClose={onCancel} title="저장하지 않은 변경이 있어요">
      <p className={styles.text}>{`${subject}의 변경을 저장할까요? 저장하지 않으면 변경이 사라집니다.`}</p>
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button variant="outline" onClick={onDiscard}>
          저장 안 함
        </Button>
        <Button onClick={onSave}>저장</Button>
      </div>
    </Sheet>
  );
}

export interface ConflictSheetProps {
  /** The file whose save was stopped; null hides the sheet. */
  path: string | null;
  onUseDisk(): void;
  onOverwrite(): void;
  onCancel(): void;
}

export function ConflictSheet({ path, onUseDisk, onOverwrite, onCancel }: ConflictSheetProps) {
  return (
    <Sheet open={path !== null} onClose={onCancel} title="다른 곳에서 파일이 바뀌었어요">
      <p className={styles.text}>
        {path && `이 탭을 연 뒤에 다른 프로그램이 ${baseName(path)}을(를) 고쳤습니다. 어느 쪽을 남길까요?`}
      </p>
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button variant="outline" onClick={onUseDisk}>
          디스크 내용 불러오기
        </Button>
        <Button onClick={onOverwrite}>내 내용으로 덮어쓰기</Button>
      </div>
    </Sheet>
  );
}
