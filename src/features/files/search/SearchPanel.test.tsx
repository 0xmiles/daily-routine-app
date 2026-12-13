import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { SearchRequest } from "./runSearch";
import { SearchPanel } from "./SearchPanel";
import { EMPTY_SEARCH, type SearchState } from "./useFolderSearch";

function Harness({ state, onRequest, onOpenMatch }: { state: SearchState; onRequest(request: SearchRequest): void; onOpenMatch(path: string, line: number): void }) {
  const [request, setRequest] = useState(EMPTY_SEARCH);
  return (
    <SearchPanel
      request={request}
      onRequestChange={(next) => {
        setRequest(next);
        onRequest(next);
      }}
      state={state}
      onCancel={() => {}}
      onOpenMatch={onOpenMatch}
      focusKey={0}
    />
  );
}

const found: SearchState = {
  status: "done",
  outcome: {
    kind: "done",
    matchCount: 2,
    filesScanned: 10,
    truncated: false,
    files: [
      {
        path: "src/memo/store.ts",
        matches: [
          { line: 3, column: 6, length: 4, preview: "const memo = 1;", previewColumn: 6 },
          { line: 9, column: 0, length: 4, preview: "memo++;", previewColumn: 0 },
        ],
      },
    ],
  },
};

describe("SearchPanel", () => {
  it("sends the query, the three toggles and the file filters", async () => {
    const onRequest = vi.fn();
    render(<Harness state={{ status: "idle" }} onRequest={onRequest} onOpenMatch={() => {}} />);
    await userEvent.type(screen.getByRole("searchbox", { name: "폴더에서 찾기" }), "memo");
    await userEvent.click(screen.getByRole("button", { name: "대소문자 구분" }));
    await userEvent.click(screen.getByRole("button", { name: "단어 단위로" }));
    await userEvent.click(screen.getByRole("button", { name: "정규식" }));
    await userEvent.click(screen.getByRole("button", { name: /파일 필터/ }));
    await userEvent.type(screen.getByLabelText("포함할 파일"), "*.kt");
    expect(onRequest).toHaveBeenLastCalledWith({
      query: "memo",
      caseSensitive: true,
      wholeWord: true,
      regex: true,
      include: "*.kt",
      exclude: "",
    });
    expect(screen.getByRole("button", { name: "정규식" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("lists matches by file and opens the clicked line", async () => {
    const onOpenMatch = vi.fn();
    render(<Harness state={found} onRequest={() => {}} onOpenMatch={onOpenMatch} />);
    expect(screen.getByRole("status").textContent).toBe("파일 1개에서 2건");
    expect(screen.getByText("store.ts")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /9\s*memo\+\+;/ }));
    expect(onOpenMatch).toHaveBeenCalledWith("src/memo/store.ts", 9);
  });

  it("explains a broken regular expression and a cut-off search", () => {
    const { rerender } = render(
      <Harness state={{ status: "done", outcome: { kind: "invalid", message: "Unterminated group" } }} onRequest={() => {}} onOpenMatch={() => {}} />,
    );
    expect(screen.getByRole("status").textContent).toBe("정규식 오류: Unterminated group");
    rerender(
      <Harness
        state={{ status: "done", outcome: { kind: "done", files: [], matchCount: 2000, filesScanned: 5, truncated: true } }}
        onRequest={() => {}}
        onOpenMatch={() => {}}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe("2,000건에서 멈췄습니다. 검색어를 좁혀 주세요.");
  });

  it("shows progress with a stop button while searching", () => {
    render(<Harness state={{ status: "searching", filesScanned: 1234 }} onRequest={() => {}} onOpenMatch={() => {}} />);
    expect(screen.getByRole("status").textContent).toContain("파일 1,234개 확인 중");
    expect(screen.getByRole("button", { name: "멈춤" })).toBeTruthy();
  });
});
