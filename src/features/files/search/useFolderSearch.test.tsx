import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DirectoryHandle } from "../fs/handles";
import { EMPTY_SEARCH, useFolderSearch } from "./useFolderSearch";

class FakeWorker {
  static sent: unknown[] = [];
  onmessage: unknown = null;
  postMessage(message: unknown) {
    FakeWorker.sent.push(message);
  }
  terminate() {}
}

const root = {} as DirectoryHandle;

beforeEach(() => {
  FakeWorker.sent = [];
  vi.useFakeTimers();
  vi.stubGlobal("Worker", FakeWorker);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useFolderSearch", () => {
  it("waits for typing to pause before searching", () => {
    const { result } = renderHook(() => useFolderSearch(root, { ...EMPTY_SEARCH, query: "memo" }));
    expect(FakeWorker.sent.filter((message) => (message as { type: string }).type === "search")).toHaveLength(0);
    act(() => vi.advanceTimersByTime(300));
    expect(result.current.state).toEqual({ status: "searching", filesScanned: 0 });
  });

  it("stays stopped when stop is pressed before typing pauses", () => {
    const { result } = renderHook(() => useFolderSearch(root, { ...EMPTY_SEARCH, query: "memo" }));
    act(() => result.current.cancel());
    act(() => vi.advanceTimersByTime(300));
    expect(result.current.state).toEqual({ status: "done", outcome: { kind: "cancelled" } });
    expect(FakeWorker.sent.filter((message) => (message as { type: string }).type === "search")).toHaveLength(0);
  });
});
