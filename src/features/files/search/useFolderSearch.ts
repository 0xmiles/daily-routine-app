"use client";

import { useEffect, useRef, useState } from "react";
import type { DirectoryHandle } from "../fs/handles";
import type { SearchRequest } from "./runSearch";
import type { WorkerOutcome, WorkerRequest, WorkerResponse } from "./search.worker";

export type SearchState =
  | { status: "idle" }
  | { status: "searching"; filesScanned: number }
  | { status: "done"; outcome: WorkerOutcome };

const TYPING_PAUSE_MS = 300;

export const EMPTY_SEARCH: SearchRequest = {
  query: "",
  caseSensitive: false,
  wholeWord: false,
  regex: false,
  include: "",
  exclude: "",
};

export interface FolderSearch {
  state: SearchState;
  cancel(): void;
}

/** Runs `request` in a Web Worker 300ms after it stops changing; a newer request replaces the running one. */
export function useFolderSearch(root: DirectoryHandle, request: SearchRequest): FolderSearch {
  const workerRef = useRef<Worker | null>(null);
  const latestId = useRef(0);
  const [state, setState] = useState<SearchState>({ status: "idle" });

  useEffect(() => {
    if (typeof Worker === "undefined") return;
    const worker = new Worker(new URL("./search.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      if (response.id !== latestId.current) return;
      setState(response.type === "progress" ? { status: "searching", filesScanned: response.filesScanned } : { status: "done", outcome: response.outcome });
    };
    workerRef.current = worker;
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const requestKey = JSON.stringify(request);
  useEffect(() => {
    latestId.current += 1;
    const id = latestId.current;
    workerRef.current?.postMessage({ type: "cancel" } satisfies WorkerRequest);
    if (!request.query) return;
    const timer = window.setTimeout(() => {
      setState({ status: "searching", filesScanned: 0 });
      workerRef.current?.postMessage({ type: "search", id, root, request } satisfies WorkerRequest);
    }, TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
    // requestKey stands for request's fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, requestKey]);

  const cancel = () => {
    latestId.current += 1;
    workerRef.current?.postMessage({ type: "cancel" } satisfies WorkerRequest);
    setState({ status: "done", outcome: { kind: "cancelled" } });
  };

  return { state: request.query ? state : { status: "idle" }, cancel };
}
