import { fileKindOf } from "./fileKinds";
import type { ReadResult, UnsupportedReason } from "./fs/fileSystem";

export type TabContent =
  | { kind: "loading" }
  | { kind: "text"; text: string; savedText: string; lastModified: number }
  | { kind: "image"; file: File }
  | { kind: "unsupported"; reason: UnsupportedReason | "missing" };

export interface OpenTab {
  path: string;
  content: TabContent;
  /** Markdown only: the rendered page or its source. Other text files are always "edit". */
  mode: "view" | "edit";
  /** A line to put the cursor on (from a search result); null once the editor has used it. */
  cursorLine: number | null;
}

export interface TabsState {
  tabs: OpenTab[];
  activePath: string | null;
}

export type TabsAction =
  | { type: "open"; path: string; line?: number }
  | { type: "activate"; path: string }
  | { type: "close"; path: string }
  /** First read, or the person chose the disk version over their edits. */
  | { type: "loaded"; path: string; result: ReadResult }
  /** The file changed on disk; ignored if the tab has unsaved edits. */
  | { type: "reloaded"; path: string; result: ReadResult }
  | { type: "edit"; path: string; text: string }
  | { type: "saved"; path: string; text: string; lastModified: number }
  | { type: "toggleMode"; path: string }
  | { type: "cursorUsed"; path: string };

export const initialTabs: TabsState = { tabs: [], activePath: null };

export function isDirty(tab: OpenTab): boolean {
  return tab.content.kind === "text" && tab.content.text !== tab.content.savedText;
}

export function activeTab(state: TabsState): OpenTab | undefined {
  return state.tabs.find((tab) => tab.path === state.activePath);
}

export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
  switch (action.type) {
    case "open":
      return openTab(state, action.path, action.line ?? null);
    case "activate":
      return { ...state, activePath: action.path };
    case "close":
      return closeTab(state, action.path);
    case "loaded":
      return updateTab(state, action.path, (tab) => ({ ...tab, content: contentFrom(action.result) }));
    case "reloaded":
      return updateTab(state, action.path, (tab) => (isDirty(tab) ? tab : { ...tab, content: contentFrom(action.result) }));
    case "edit":
      return updateText(state, action.path, (content) => ({ ...content, text: action.text }));
    case "saved":
      return updateText(state, action.path, (content) => ({
        ...content,
        savedText: action.text,
        lastModified: action.lastModified,
      }));
    case "toggleMode":
      return updateTab(state, action.path, (tab) => ({ ...tab, mode: tab.mode === "view" ? "edit" : "view" }));
    case "cursorUsed":
      return updateTab(state, action.path, (tab) => ({ ...tab, cursorLine: null }));
  }
}

function openTab(state: TabsState, path: string, line: number | null): TabsState {
  const jumpToLine = (tab: OpenTab): OpenTab => (line === null ? tab : { ...tab, mode: "edit", cursorLine: line });
  if (state.tabs.some((tab) => tab.path === path)) {
    return { ...updateTab(state, path, jumpToLine), activePath: path };
  }
  const mode = fileKindOf(path) === "markdown" ? "view" : "edit";
  const tab = jumpToLine({ path, content: { kind: "loading" }, mode, cursorLine: null });
  return { tabs: [...state.tabs, tab], activePath: path };
}

function closeTab(state: TabsState, path: string): TabsState {
  const index = state.tabs.findIndex((tab) => tab.path === path);
  if (index === -1) return state;
  const tabs = state.tabs.filter((tab) => tab.path !== path);
  if (state.activePath !== path) return { ...state, tabs };
  const neighbour = tabs[index] ?? tabs[index - 1] ?? null;
  return { tabs, activePath: neighbour?.path ?? null };
}

function contentFrom(result: ReadResult): TabContent {
  switch (result.kind) {
    case "text":
      return { kind: "text", text: result.text, savedText: result.text, lastModified: result.lastModified };
    case "image":
      return { kind: "image", file: result.file };
    case "unsupported":
      return { kind: "unsupported", reason: result.reason };
    case "missing":
      return { kind: "unsupported", reason: "missing" };
  }
}

function updateTab(state: TabsState, path: string, change: (tab: OpenTab) => OpenTab): TabsState {
  return { ...state, tabs: state.tabs.map((tab) => (tab.path === path ? change(tab) : tab)) };
}

type TextContent = Extract<TabContent, { kind: "text" }>;

function updateText(state: TabsState, path: string, change: (content: TextContent) => TextContent): TabsState {
  return updateTab(state, path, (tab) => (tab.content.kind === "text" ? { ...tab, content: change(tab.content) } : tab));
}
