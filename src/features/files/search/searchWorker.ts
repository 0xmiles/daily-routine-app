import type { DirectoryHandle } from "../fs/handles";
import type { SearchRequest } from "./runSearch";
import type { WorkerRequest, WorkerResponse } from "./search.worker";

/**
 * Cancelling is cooperative, so a regular expression stuck in catastrophic
 * backtracking never sees it. A worker that has not answered its last search
 * by the time the next one starts is replaced, at the cost of its text cache.
 */
export class SearchWorker {
  private readonly onResponse: (response: WorkerResponse) => void;
  private worker: Worker;
  private runningId: number | null = null;

  private constructor(onResponse: (response: WorkerResponse) => void) {
    this.onResponse = onResponse;
    this.worker = this.start();
  }

  static create(onResponse: (response: WorkerResponse) => void): SearchWorker | null {
    return typeof Worker === "undefined" ? null : new SearchWorker(onResponse);
  }

  search(id: number, root: DirectoryHandle, request: SearchRequest) {
    if (this.runningId !== null) this.restart();
    this.runningId = id;
    this.send({ type: "search", id, root, request });
  }

  /** Asks the running search to stop at its next file. */
  cancel() {
    this.send({ type: "cancel" });
  }

  /** Stops the running search now, even one that never yields. */
  stop() {
    if (this.runningId === null) return;
    this.restart();
  }

  dispose() {
    this.worker.terminate();
  }

  private start(): Worker {
    const worker = new Worker(new URL("./search.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (event.data.type === "result" && event.data.id === this.runningId) this.runningId = null;
      this.onResponse(event.data);
    };
    return worker;
  }

  private restart() {
    this.worker.terminate();
    this.worker = this.start();
    this.runningId = null;
  }

  private send(message: WorkerRequest) {
    this.worker.postMessage(message);
  }
}
