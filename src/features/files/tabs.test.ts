import { describe, expect, it } from "vitest";
import { activeTab, initialTabs, isDirty, tabsReducer, type TabsState } from "./tabs";

const text = (value: string, lastModified = 1) => ({ kind: "text" as const, text: value, lastModified });

function openLoaded(state: TabsState, path: string, value = "body"): TabsState {
  const opened = tabsReducer(state, { type: "open", path });
  return tabsReducer(opened, { type: "loaded", path, result: text(value) });
}

describe("tabsReducer", () => {
  it("opens a tab and makes it active; opening it again only activates it", () => {
    let state = openLoaded(initialTabs, "a.ts");
    state = openLoaded(state, "b.ts");
    state = tabsReducer(state, { type: "open", path: "a.ts" });
    expect(state.tabs.map((tab) => tab.path)).toEqual(["a.ts", "b.ts"]);
    expect(state.activePath).toBe("a.ts");
  });

  it("starts markdown in the reading view and other files in the editor", () => {
    let state = tabsReducer(initialTabs, { type: "open", path: "README.md" });
    state = tabsReducer(state, { type: "open", path: "main.ts" });
    expect(state.tabs.map((tab) => tab.mode)).toEqual(["view", "edit"]);
  });

  it("opens markdown in the editor when jumping to a line", () => {
    const state = tabsReducer(initialTabs, { type: "open", path: "README.md", line: 12 });
    expect(state.tabs[0]).toMatchObject({ mode: "edit", cursorLine: 12 });
  });

  it("moves an open tab to the requested line", () => {
    let state = openLoaded(initialTabs, "README.md");
    state = tabsReducer(state, { type: "open", path: "README.md", line: 3 });
    expect(state.tabs[0]).toMatchObject({ mode: "edit", cursorLine: 3 });
  });

  it("tracks unsaved edits and clears them on save", () => {
    let state = openLoaded(initialTabs, "a.ts", "one");
    state = tabsReducer(state, { type: "edit", path: "a.ts", text: "two" });
    expect(isDirty(state.tabs[0])).toBe(true);
    state = tabsReducer(state, { type: "saved", path: "a.ts", text: "two", lastModified: 9 });
    expect(isDirty(state.tabs[0])).toBe(false);
    expect(state.tabs[0].content).toMatchObject({ lastModified: 9 });
  });

  it("keeps edits typed while a save was in flight", () => {
    let state = openLoaded(initialTabs, "a.ts", "one");
    state = tabsReducer(state, { type: "edit", path: "a.ts", text: "two" });
    state = tabsReducer(state, { type: "edit", path: "a.ts", text: "three" });
    state = tabsReducer(state, { type: "saved", path: "a.ts", text: "two", lastModified: 9 });
    expect(state.tabs[0].content).toMatchObject({ text: "three", savedText: "two" });
    expect(isDirty(state.tabs[0])).toBe(true);
  });

  it("activates the neighbour when the active tab closes", () => {
    let state = openLoaded(initialTabs, "a.ts");
    state = openLoaded(state, "b.ts");
    state = openLoaded(state, "c.ts");
    state = tabsReducer(state, { type: "activate", path: "b.ts" });
    state = tabsReducer(state, { type: "close", path: "b.ts" });
    expect(state.activePath).toBe("c.ts");
    state = tabsReducer(state, { type: "close", path: "c.ts" });
    expect(state.activePath).toBe("a.ts");
    state = tabsReducer(state, { type: "close", path: "a.ts" });
    expect(state.activePath).toBeNull();
  });

  it("reloads a clean tab from disk but never overwrites unsaved edits", () => {
    let state = openLoaded(initialTabs, "a.ts", "one");
    state = tabsReducer(state, { type: "reloaded", path: "a.ts", result: text("disk", 5) });
    expect(state.tabs[0].content).toMatchObject({ text: "disk", savedText: "disk", lastModified: 5 });

    state = tabsReducer(state, { type: "edit", path: "a.ts", text: "mine" });
    state = tabsReducer(state, { type: "reloaded", path: "a.ts", result: text("disk2", 6) });
    expect(state.tabs[0].content).toMatchObject({ text: "mine", lastModified: 5 });
  });

  it("replaces unsaved edits when the person chooses the disk version", () => {
    let state = openLoaded(initialTabs, "a.ts", "one");
    state = tabsReducer(state, { type: "edit", path: "a.ts", text: "mine" });
    state = tabsReducer(state, { type: "loaded", path: "a.ts", result: text("disk", 7) });
    expect(state.tabs[0].content).toMatchObject({ text: "disk", savedText: "disk" });
  });

  it("toggles markdown between reading and editing", () => {
    let state = openLoaded(initialTabs, "a.md");
    state = tabsReducer(state, { type: "toggleMode", path: "a.md" });
    expect(activeTab(state)?.mode).toBe("edit");
    state = tabsReducer(state, { type: "toggleMode", path: "a.md" });
    expect(activeTab(state)?.mode).toBe("view");
  });

  it("shows why a file cannot be opened", () => {
    let state = tabsReducer(initialTabs, { type: "open", path: "a.bin" });
    state = tabsReducer(state, { type: "loaded", path: "a.bin", result: { kind: "unsupported", reason: "binary" } });
    expect(state.tabs[0].content).toEqual({ kind: "unsupported", reason: "binary" });
    state = tabsReducer(state, { type: "loaded", path: "a.bin", result: { kind: "missing" } });
    expect(state.tabs[0].content).toEqual({ kind: "unsupported", reason: "missing" });
  });
});
