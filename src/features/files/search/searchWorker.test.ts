import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DirectoryHandle } from "../fs/handles";
import type { WorkerResponse } from "./search.worker";
import { SearchWorker } from "./searchWorker";
import { EMPTY_SEARCH } from "./useFolderSearch";

class FakeWorker {
  static created: FakeWorker[] = [];
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  sent: unknown[] = [];
  terminated = false;
  constructor() {
    FakeWorker.created.push(this);
  }
  postMessage(message: unknown) {
    this.sent.push(message);
  }
  terminate() {
    this.terminated = true;
  }
  answer(response: WorkerResponse) {
    this.onmessage?.({ data: response } as MessageEvent<WorkerResponse>);
  }
}

const root = {} as DirectoryHandle;
const request = { ...EMPTY_SEARCH, query: "(a+)+$", regex: true };

beforeEach(() => {
  FakeWorker.created = [];
  vi.stubGlobal("Worker", FakeWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SearchWorker", () => {
  it("keeps one worker, and its cache, while searches answer", () => {
    const worker = SearchWorker.create(() => {});
    worker?.search(1, root, request);
    FakeWorker.created[0].answer({ type: "result", id: 1, outcome: { kind: "cancelled" } });
    worker?.search(2, root, request);
    expect(FakeWorker.created).toHaveLength(1);
  });

  it("replaces a worker that never answered its last search", () => {
    const onResponse = vi.fn();
    const worker = SearchWorker.create(onResponse);
    worker?.search(1, root, request);
    worker?.cancel();
    worker?.search(2, root, request);

    const [stuck, fresh] = FakeWorker.created;
    expect(stuck.terminated).toBe(true);
    expect(fresh.sent).toEqual([{ type: "search", id: 2, root, request }]);
    fresh.answer({ type: "progress", id: 2, filesScanned: 100 });
    expect(onResponse).toHaveBeenCalledWith({ type: "progress", id: 2, filesScanned: 100 });
  });

  it("stop ends a running search at once but leaves an idle worker alone", () => {
    const worker = SearchWorker.create(() => {});
    worker?.stop();
    expect(FakeWorker.created).toHaveLength(1);
    worker?.search(1, root, request);
    worker?.stop();
    expect(FakeWorker.created[0].terminated).toBe(true);
    expect(FakeWorker.created).toHaveLength(2);
  });
});
