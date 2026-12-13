"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { cx } from "@/ui/primitives";
import { baseName, parentPath } from "../paths";
import type { LineMatch } from "./matcher";
import type { FileMatches, SearchRequest } from "./runSearch";
import { MATCH_LIMIT } from "./runSearch";
import type { SearchState } from "./useFolderSearch";
import styles from "./SearchPanel.module.css";

export interface SearchPanelProps {
  request: SearchRequest;
  onRequestChange(request: SearchRequest): void;
  state: SearchState;
  onCancel(): void;
  onOpenMatch(path: string, line: number): void;
  /** Changes when ⌘⇧F is pressed, to put the cursor back in the search box. */
  focusKey: number;
}

type Toggle = "caseSensitive" | "wholeWord" | "regex";

const TOGGLES: Array<{ key: Toggle; label: string; name: string }> = [
  { key: "caseSensitive", label: "Aa", name: "대소문자 구분" },
  { key: "wholeWord", label: "ab", name: "단어 단위로" },
  { key: "regex", label: ".*", name: "정규식" },
];

const count = new Intl.NumberFormat("ko-KR");

export function SearchPanel({ request, onRequestChange, state, onCancel, onOpenMatch, focusKey }: SearchPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(Boolean(request.include || request.exclude));
  const change = (patch: Partial<SearchRequest>) => onRequestChange({ ...request, ...patch });

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusKey]);

  return (
    <div className={styles.panel}>
      <QueryRow request={request} onChange={change} inputRef={inputRef} />
      <button type="button" className={styles.filtersButton} aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
        {filtersOpen ? "▾" : "▸"} 파일 필터
      </button>
      {filtersOpen && <FilterInputs request={request} onChange={change} />}
      <SearchStatus state={state} onCancel={onCancel} />
      {state.status === "done" && state.outcome.kind === "done" && (
        <ResultList files={state.outcome.files} onOpenMatch={onOpenMatch} />
      )}
    </div>
  );
}

interface QueryRowProps {
  request: SearchRequest;
  onChange(patch: Partial<SearchRequest>): void;
  inputRef: RefObject<HTMLInputElement | null>;
}

function QueryRow({ request, onChange, inputRef }: QueryRowProps) {
  return (
    <div className={styles.queryRow}>
      <input
        ref={inputRef}
        className={styles.input}
        type="search"
        value={request.query}
        placeholder="폴더에서 찾기"
        aria-label="폴더에서 찾기"
        spellCheck={false}
        onChange={(event) => onChange({ query: event.target.value })}
      />
      {TOGGLES.map((toggle) => (
        <button
          key={toggle.key}
          type="button"
          className={cx(styles.toggle, request[toggle.key] && styles.toggleOn)}
          aria-pressed={request[toggle.key]}
          aria-label={toggle.name}
          title={toggle.name}
          onClick={() => onChange({ [toggle.key]: !request[toggle.key] })}
        >
          {toggle.label}
        </button>
      ))}
    </div>
  );
}

function FilterInputs({ request, onChange }: { request: SearchRequest; onChange(patch: Partial<SearchRequest>): void }) {
  const includeId = useId();
  const excludeId = useId();
  return (
    <div className={styles.filters}>
      <label htmlFor={includeId}>포함할 파일</label>
      <input
        id={includeId}
        className={styles.input}
        value={request.include}
        placeholder="예: *.kt, src/**"
        spellCheck={false}
        onChange={(event) => onChange({ include: event.target.value })}
      />
      <label htmlFor={excludeId}>제외할 파일</label>
      <input
        id={excludeId}
        className={styles.input}
        value={request.exclude}
        placeholder="예: test/**, *.snap"
        spellCheck={false}
        onChange={(event) => onChange({ exclude: event.target.value })}
      />
      <p className={styles.hint}>.gitignore, .git, node_modules, 바이너리, 1MB 넘는 파일은 늘 뺍니다.</p>
    </div>
  );
}

function SearchStatus({ state, onCancel }: { state: SearchState; onCancel(): void }) {
  if (state.status === "idle") return null;
  if (state.status === "searching") {
    return (
      <p className={styles.status} role="status">
        파일 {count.format(state.filesScanned)}개 확인 중…
        <button type="button" className={styles.stop} onClick={onCancel}>
          멈춤
        </button>
      </p>
    );
  }
  return (
    <p className={cx(styles.status, state.outcome.kind !== "done" && styles.problem)} role="status">
      {outcomeText(state.outcome)}
    </p>
  );
}

function outcomeText(outcome: Extract<SearchState, { status: "done" }>["outcome"]): string {
  switch (outcome.kind) {
    case "invalid":
      return `정규식 오류: ${outcome.message}`;
    case "failed":
      return `검색하지 못했습니다: ${outcome.message}`;
    case "cancelled":
      return "검색을 멈췄습니다.";
    case "done":
      if (outcome.matchCount === 0) return `파일 ${count.format(outcome.filesScanned)}개에서 찾지 못했습니다.`;
      if (outcome.truncated) return `${count.format(MATCH_LIMIT)}건에서 멈췄습니다. 검색어를 좁혀 주세요.`;
      return `파일 ${count.format(outcome.files.length)}개에서 ${count.format(outcome.matchCount)}건`;
  }
}

function ResultList({ files, onOpenMatch }: { files: FileMatches[]; onOpenMatch(path: string, line: number): void }) {
  return (
    <ul className={styles.results}>
      {files.map((file) => (
        <li key={file.path}>
          <p className={styles.fileName} title={file.path}>
            {baseName(file.path)}
            <span className={styles.fileFolder}>{parentPath(file.path)}</span>
            <span className={styles.fileCount}>{file.matches.length}</span>
          </p>
          {file.matches.map((match) => (
            <button
              key={`${match.line}:${match.column}`}
              type="button"
              className={styles.match}
              onClick={() => onOpenMatch(file.path, match.line)}
            >
              <span className={styles.lineNumber}>{match.line}</span>
              <MatchPreview match={match} />
            </button>
          ))}
        </li>
      ))}
    </ul>
  );
}

function MatchPreview({ match }: { match: LineMatch }) {
  const { preview, previewColumn, length } = match;
  return (
    <span className={styles.preview}>
      {preview.slice(0, previewColumn).trimStart()}
      <mark className={styles.mark}>{preview.slice(previewColumn, previewColumn + length)}</mark>
      {preview.slice(previewColumn + length)}
    </span>
  );
}
