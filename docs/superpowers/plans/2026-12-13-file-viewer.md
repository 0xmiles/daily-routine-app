# 파일 뷰어·편집기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 맥의 Chromium 브라우저에서 로컬 폴더를 열어 코드·마크다운을 탭으로 보고 고치고, 폴더 전체를 검색하는 "파일" 메뉴를 만든다.

**Architecture:** File System Access API 핸들을 브라우저 안에서만 다룬다. 순수 로직(경로, 파일 종류, frontmatter, 탭 상태, 검색 일치·필터)은 node 테스트로, 파일 시스템 접근은 메모리 가짜 핸들로 검증한다. 검색은 Web Worker가 `runSearch`를 돌린다. 편집기와 마크다운 코드 블록은 `@lezer/highlight`의 `classHighlighter` 클래스(`tok-*`)를 함께 쓰고, 색은 테마 CSS 변수에서 온다.

**Tech Stack:** Next.js 16 App Router(클라이언트 컴포넌트), React 19, CodeMirror 6, react-markdown 10 + remark-gfm·remark-math + rehype-raw·rehype-sanitize·rehype-katex, yaml, mermaid(동적 import), ignore, picomatch, Vitest.

설계: `docs/superpowers/specs/2026-12-13-file-viewer-design.md`

---

## 파일 지도 (`src/features/files/`)

| 파일 | 책임 |
|---|---|
| `fs/handles.ts` | 이 기능이 쓰는 핸들 인터페이스(`DirectoryHandle`, `FileHandle`)와 브라우저 지원 판별 |
| `fs/fakeHandles.ts` | 테스트용 메모리 핸들 |
| `fs/fileSystem.ts` | 디렉터리 목록, 경로로 핸들 찾기, 텍스트 읽기(`ReadResult`), 저장(`WriteResult`) |
| `fs/recentFolders.ts` | IndexedDB에 최근 폴더 핸들 저장(최대 5개), 권한 확인 |
| `paths.ts` | `joinPath`, `parentPath`, `resolveRelativePath`, `extensionOf` |
| `fileKinds.ts` | `fileKindOf`, `looksBinary`, `decodeUtf8`, 크기 한도 |
| `frontmatter.ts` | `splitFrontmatter`, `parseFrontmatter` → 표시용 필드 |
| `headings.ts` | `slugify`, `uniqueSlugs` (목차와 `#` 링크) |
| `tabs.ts` | 탭 상태 reducer와 폴더별 탭 기억 |
| `search/matcher.ts` | `buildSearchPattern`, `findLineMatches` |
| `search/pathFilter.ts` | `.gitignore`·포함·제외 glob·항상 빼는 경로 |
| `search/runSearch.ts` | 폴더를 돌며 읽고(캐시) 일치를 모은다. `AbortSignal`, 진행 콜백 |
| `search/search.worker.ts` | Worker 진입점 |
| `search/useFolderSearch.ts` | Worker를 띄우고 300ms 지연·취소를 다루는 훅 |
| `editor/languages.ts` | 파일 이름·코드 펜스 이름 → CodeMirror 언어 |
| `editor/CodeEditor.tsx` | CodeMirror 편집기 컴포넌트 |
| `editor/highlight.ts` | 코드 블록용 정적 강조(`highlightCode`) |
| `markdown/*` | `MarkdownView`, `FrontmatterCard`, `TableOfContents`, `CodeBlock`, `MermaidBlock`, `LocalImage`, `sanitizeSchema` |
| `FilesPage.tsx` | 지원 판별, 폴더 열기 화면, 작업 화면 전환 |
| `Workbench.tsx` | 왼쪽 패널·탭 막대·본문, 단축키 |
| `FileTree.tsx`, `TabBar.tsx`, `SearchPanel.tsx`, `FileContent.tsx` | 각 화면 조각 |
| `sheets.tsx` | 저장 안 함 확인 시트, 외부 변경 충돌 시트 |
| `syntax.module.css` | `tok-*` 색 배정(테마 변수) |

수정: `src/features/shell/sections.ts`, `Drawer.tsx`, `Drawer.module.css`, `icons.tsx`, `src/ui/tokens.css`, `src/app/(app)/files/page.tsx`(새로).

## 핵심 타입

```ts
// fs/handles.ts
export interface FileHandle { kind: "file"; name: string; getFile(): Promise<File>; createWritable(): Promise<WritableFile>; }
export interface DirectoryHandle { kind: "directory"; name: string; values(): AsyncIterable<FileHandle | DirectoryHandle>;
  getDirectoryHandle(name: string): Promise<DirectoryHandle>; getFileHandle(name: string): Promise<FileHandle>; }

// fs/fileSystem.ts
export type ReadResult =
  | { kind: "text"; text: string; lastModified: number }
  | { kind: "image"; file: File }
  | { kind: "unsupported"; reason: "binary" | "too-large" | "not-utf8" }
  | { kind: "missing" };
export type WriteResult =
  | { kind: "saved"; lastModified: number }
  | { kind: "conflict"; diskLastModified: number }
  | { kind: "missing" };

// tabs.ts
export interface OpenTab { path: string; content: TabContent; mode: "view" | "edit"; cursorLine: number | null; }
export type TabContent =
  | { kind: "loading" }
  | { kind: "text"; text: string; savedText: string; lastModified: number }
  | { kind: "image"; file: File }
  | { kind: "unsupported"; reason: "binary" | "too-large" | "not-utf8" | "missing" };

// search
export interface SearchOptions { caseSensitive: boolean; wholeWord: boolean; regex: boolean; include: string; exclude: string; }
export interface FileMatches { path: string; matches: LineMatch[] }
export interface LineMatch { line: number; column: number; length: number; preview: string; previewStart: number }
```

## Task 1: 순수 함수 (경로, 파일 종류, frontmatter, 제목 slug)

- [ ] `paths.test.ts`: `resolveRelativePath("docs/a.md", "../img/x.png") === "img/x.png"`, 루트 밖(`"../../x"`)은 `null`, `#`·쿼리 제거, `%20` 디코드, 절대 URL(`https:`, `mailto:`)은 `null`.
- [ ] `fileKinds.test.ts`: `.md`·`.markdown` → markdown, `.png`·`.svg` → image, 나머지 → text. NUL 바이트 → binary. 잘못된 UTF-8 → `null`.
- [ ] `frontmatter.test.ts`: `---\n...\n---` 분리, CRLF, frontmatter 없음, YAML 오류 → `invalid`, 날짜 문자열·Date → "2026년 12월 13일", 배열 → list, boolean, 중첩 객체 → nested, `title` 분리.
- [ ] `headings.test.ts`: "Hello World!" → `hello-world`, 한글 유지, 중복 → `-1`, `-2`.
- [ ] 구현 → `npx vitest run src/features/files` 통과 → 커밋.

## Task 2: 파일 시스템 계층

- [ ] `fakeHandles.ts`: `createFakeFolder({ "a.md": "text", "src/x.ts": "..." })`, 파일별 `lastModified`, 외부 수정·삭제 도우미.
- [ ] `fileSystem.test.ts`: `listDirectory`(폴더 먼저·이름순·`.git` 숨김), `readFile`(text/image/binary/too-large/not-utf8/missing), `writeTextFile`(saved, 외부 수정 → conflict, `force`로 덮어쓰기, 삭제 → missing).
- [ ] 구현 → 테스트 통과 → 커밋.

## Task 3: 탭 상태

- [ ] `tabs.test.ts`: 열기(중복은 활성화만), 마크다운은 `view`·나머지는 `edit`, `cursorLine`을 주면 `edit`, 편집 → dirty, 저장 → clean, 닫기 → 이웃 탭 활성, 외부 변경 다시 불러오기(dirty면 무시), 모드 전환.
- [ ] 구현 → 통과 → 커밋.

## Task 4: 검색 코어

- [ ] `matcher.test.ts`: 리터럴 특수문자 이스케이프, 대소문자, 단어 단위(한글 경계 포함), 정규식 오류 → `{ error }`, 빈 일치 건너뛰기, 긴 줄 미리보기 자르기, 한도.
- [ ] `pathFilter.test.ts`: `.git`·`node_modules` 항상 제외, `.gitignore` 규칙, 포함 glob(`*.kt` → 모든 깊이), 제외 glob.
- [ ] `runSearch.test.ts`(가짜 폴더): 결과 묶음·합계, 1MB 초과·바이너리 건너뛰기, 2,000건 한도 `truncated`, `AbortSignal`, 캐시 재사용(lastModified 같으면 다시 읽지 않음).
- [ ] 구현 → 통과 → 커밋.

## Task 5: 메뉴와 폴더 열기 화면

- [ ] `sections.ts`에 `files` 추가, `Drawer`에 "파일"(지원할 때만), `tokens.css`에 `--tab-files`, 아이콘.
- [ ] `/files` 페이지, `FilesPage`(미지원 안내 / 폴더 열기 / 최근 폴더 / 다시 열기).
- [ ] `FilesPage.test.tsx`: 미지원 브라우저 안내, 지원 시 "폴더 열기" 버튼.
- [ ] 커밋.

## Task 6: 작업 화면 (트리, 탭, 편집기, 저장)

- [ ] `FileTree`, `TabBar`, `CodeEditor`(언어, `tok-*` 강조, ⌘F, 줄 이동), `Workbench`(⌘S, ⌥W, ⌘E, ⌘⇧F, beforeunload, 포커스 시 외부 변경 확인), `sheets.tsx`.
- [ ] `Workbench.test.tsx`(가짜 폴더): 트리에서 파일 열기 → 탭, 편집 → ●, 저장 안 한 탭 닫기 → 시트, ⌘S 저장 → 가짜 파일 내용 변경, 외부 변경 후 저장 → 충돌 시트.
- [ ] 커밋.

## Task 7: 마크다운 보기

- [ ] `MarkdownView`(노트 스타일), `FrontmatterCard`, `TableOfContents`, `CodeBlock`(복사), `LocalImage`, 링크 처리, `sanitizeSchema`, KaTeX, `MermaidBlock`(동적 import, strict).
- [ ] `MarkdownView.test.tsx`: frontmatter 카드, `<script>`·`onerror`·`javascript:` 제거, 표·체크박스, 상대 `.md` 링크 → `onOpenFile`, 수식 렌더.
- [ ] 커밋.

## Task 8: 검색 화면

- [ ] `search.worker.ts`, `useFolderSearch`, `SearchPanel`(토글 세 개, 파일 필터, 진행·멈춤, 결과 묶음, 누르면 그 줄로).
- [ ] `SearchPanel.test.tsx`: 토글 상태가 요청에 실리는지, 결과를 누르면 `onOpenMatch(path, line)`.
- [ ] 커밋.

## Task 9: 마무리

- [ ] `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build`.
- [ ] Chrome에서 실제 폴더로 확인.
- [ ] 코드 리뷰·복잡도·보안 점검 후 수정, PR.
