import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeFolder, type FakeFolder } from "./fs/fakeHandles";
import type { PickedFolder } from "./fs/handles";
import { Workbench } from "./Workbench";

const routerPush = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: routerPush }) }));

function renderWorkbench(folder: FakeFolder, onCloseFolder = () => {}) {
  const recent = { id: "test-folder", name: "project", folder: folder.root as PickedFolder, openedAt: 0 };
  return render(
    <>
      <a href="/memo">메모로 가기</a>
      <Workbench folder={recent} onCloseFolder={onCloseFolder} />
    </>,
  );
}

function editorView(): EditorView {
  const element = document.querySelector<HTMLElement>(".cm-editor");
  if (!element) throw new Error("no editor on screen");
  const view = EditorView.findFromDOM(element);
  if (!view) throw new Error("no EditorView");
  return view;
}

function typeAtEnd(text: string) {
  const view = editorView();
  act(() => view.dispatch({ changes: { from: view.state.doc.length, insert: text } }));
}

async function openFromTree(name: string) {
  await userEvent.click(await screen.findByRole("treeitem", { name }));
}

const pressSave = () => fireEvent.keyDown(document, { code: "KeyS", key: "s", metaKey: true });

beforeEach(() => {
  window.localStorage.clear();
  routerPush.mockClear();
});

describe("Workbench", () => {
  it("opens a file from the tree in a tab", async () => {
    renderWorkbench(createFakeFolder({ "src/main.ts": "const a = 1;" }));
    await userEvent.click(await screen.findByRole("treeitem", { name: "src" }));
    await openFromTree("main.ts");
    expect(screen.getByRole("tab", { name: "main.ts" }).getAttribute("aria-selected")).toBe("true");
    await waitFor(() => expect(editorView().state.doc.toString()).toBe("const a = 1;"));
  });

  it("marks unsaved edits and saves them with ⌘S", async () => {
    const folder = createFakeFolder({ "a.ts": "one" });
    renderWorkbench(folder);
    await openFromTree("a.ts");
    await waitFor(() => editorView());
    typeAtEnd(" two");
    expect(screen.getByRole("button", { name: "a.ts 닫기 (저장 안 됨)" })).toBeTruthy();

    pressSave();
    await waitFor(() => expect(folder.read("a.ts")).toBe("one two"));
    expect(await screen.findByRole("button", { name: "a.ts 닫기" })).toBeTruthy();
  });

  it("asks before closing a tab with unsaved edits", async () => {
    renderWorkbench(createFakeFolder({ "a.ts": "one" }));
    await openFromTree("a.ts");
    await waitFor(() => editorView());
    typeAtEnd("!");
    await userEvent.click(screen.getByRole("button", { name: "a.ts 닫기 (저장 안 됨)" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장 안 함" }));
    expect(screen.queryByRole("tab", { name: "a.ts" })).toBeNull();
  });

  it("stops a save when another program changed the file, and can overwrite on request", async () => {
    const folder = createFakeFolder({ "a.ts": "one" });
    renderWorkbench(folder);
    await openFromTree("a.ts");
    await waitFor(() => editorView());
    folder.writeExternally("a.ts", "theirs");
    typeAtEnd(" mine");

    pressSave();
    const dialog = await screen.findByRole("dialog");
    expect(folder.read("a.ts")).toBe("theirs");
    await userEvent.click(within(dialog).getByRole("button", { name: "내 내용으로 덮어쓰기" }));
    await waitFor(() => expect(folder.read("a.ts")).toBe("one mine"));
  });

  it("shows markdown rendered, and its source with ⌘E", async () => {
    renderWorkbench(createFakeFolder({ "README.md": "# 안녕\n본문" }));
    await openFromTree("README.md");
    expect(await screen.findByRole("heading", { name: "안녕" })).toBeTruthy();

    fireEvent.keyDown(document, { code: "KeyE", key: "e", metaKey: true });
    await waitFor(() => expect(editorView().state.doc.toString()).toBe("# 안녕\n본문"));
    expect(screen.getByRole("button", { name: /보기/ })).toBeTruthy();
  });

  it("explains files it will not open", async () => {
    renderWorkbench(createFakeFolder({ "legacy.txt": new Uint8Array([0xc7, 0xd1]) }));
    await openFromTree("legacy.txt");
    expect(await screen.findByText(/UTF-8이 아닌 파일이라 열 수 없습니다/)).toBeTruthy();
  });

  it("reopens the tabs from last time", async () => {
    const folder = createFakeFolder({ "a.ts": "a", "b.ts": "b" });
    const first = renderWorkbench(folder);
    await openFromTree("a.ts");
    await openFromTree("b.ts");
    first.unmount();

    renderWorkbench(folder);
    expect(await screen.findByRole("tab", { name: "a.ts" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "b.ts" }).getAttribute("aria-selected")).toBe("true");
  });

  it("asks before another folder replaces unsaved edits", async () => {
    const onCloseFolder = vi.fn();
    renderWorkbench(createFakeFolder({ "a.ts": "one" }), onCloseFolder);
    await openFromTree("a.ts");
    await waitFor(() => editorView());
    typeAtEnd("!");
    await userEvent.click(screen.getByRole("button", { name: "다른 폴더 열기" }));
    const dialog = await screen.findByRole("dialog");
    expect(onCloseFolder).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "저장 안 함" }));
    expect(onCloseFolder).toHaveBeenCalledTimes(1);
  });

  it("holds a menu link while edits are unsaved, and follows it after saving", async () => {
    const folder = createFakeFolder({ "a.ts": "one" });
    renderWorkbench(folder);
    await openFromTree("a.ts");
    await waitFor(() => editorView());
    typeAtEnd("!");
    await userEvent.click(screen.getByRole("link", { name: "메모로 가기" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/memo"));
    expect(folder.read("a.ts")).toBe("one!");
  });

  it("keeps CRLF files clean when opened and CRLF when saved", async () => {
    const folder = createFakeFolder({ "win.ts": "a\r\nb\r\n" });
    renderWorkbench(folder);
    await openFromTree("win.ts");
    await waitFor(() => editorView());
    expect(screen.getByRole("button", { name: "win.ts 닫기" })).toBeTruthy();
    typeAtEnd("c");
    pressSave();
    await waitFor(() => expect(folder.read("win.ts")).toBe("a\r\nb\r\nc"));
  });

  it("ignores a save of a file that is still saving, and leaves the newer edits marked unsaved", async () => {
    const folder = createFakeFolder({ "a.ts": "one" });
    renderWorkbench(folder);
    await openFromTree("a.ts");
    await waitFor(() => editorView());
    typeAtEnd(" two");
    pressSave();
    typeAtEnd(" three");
    pressSave();
    await waitFor(() => expect(folder.read("a.ts")).toBe("one two"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "a.ts 닫기 (저장 안 됨)" })).toBeTruthy();
  });
});
