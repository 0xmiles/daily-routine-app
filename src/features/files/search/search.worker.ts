/// <reference lib="webworker" />
import type { DirectoryHandle } from "../fs/handles";
import { runSearch, type SearchOutcome, type SearchRequest, type TextCache } from "./runSearch";

// One worker per opened folder (see useFolderSearch and SearchWorker), so the text cache
// belongs to that folder. A new search stops the one before it.

export type WorkerRequest = { type: "search"; id: number; root: DirectoryHandle; request: SearchRequest } | { type: "cancel" };

export type WorkerOutcome = SearchOutcome | { kind: "failed"; message: string };

export type WorkerResponse =
  | { type: "progress"; id: number; filesScanned: number }
  | { type: "result"; id: number; outcome: WorkerOutcome };

const scope = self as unknown as DedicatedWorkerGlobalScope;
const cache: TextCache = new Map();
let running: AbortController | null = null;

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  running?.abort();
  running = null;
  const message = event.data;
  if (message.type === "cancel") return;

  const controller = new AbortController();
  running = controller;
  const post = (response: WorkerResponse) => scope.postMessage(response);
  try {
    const outcome = await runSearch(message.root, message.request, {
      signal: controller.signal,
      cache,
      onProgress: (filesScanned) => post({ type: "progress", id: message.id, filesScanned }),
    });
    post({ type: "result", id: message.id, outcome });
  } catch (error) {
    post({ type: "result", id: message.id, outcome: { kind: "failed", message: error instanceof Error ? error.message : String(error) } });
  }
};
