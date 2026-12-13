"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { DirectoryHandle } from "../fs/handles";
import type { SearchRequest } from "./runSearch";
import type { WorkerOutcome, WorkerResponse } from "./search.worker";
import { SearchWorker } from "./searchWorker";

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
  const latestId = useRef(0);
  const [state, setState] = useState<SearchState>({ status: "idle" });
  const workerRef = useSearchWorker(latestId, setState);

  const requestKey = JSON.stringify(request);
  useEffect(() => {
    latestId.current += 1;
    const id = latestId.current;
    workerRef.current?.cancel();
    if (!request.query) return;
    const timer = window.setTimeout(() => {
      // Stopped with the stop button while waiting for typing to pause.
      if (id !== latestId.current) return;
      setState({ status: "searching", filesScanned: 0 });
      workerRef.current?.search(id, root, request);
    }, TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
    // requestKey stands for request's fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, requestKey]);

  const cancel = () => {
    latestId.current += 1;
    workerRef.current?.stop();
    setState({ status: "done", outcome: { kind: "cancelled" } });
  };

  return { state: request.query ? state : { status: "idle" }, cancel };
}

/** Responses to anything but the latest search are dropped. */
function useSearchWorker(latestId: RefObject<number>, setState: (state: SearchState) => void) {
  const workerRef = useRef<SearchWorker | null>(null);
  useEffect(() => {
    const worker = SearchWorker.create((response) => {
      if (response.id === latestId.current) setState(stateFrom(response));
    });
    workerRef.current = worker;
    return () => {
      worker?.dispose();
      workerRef.current = null;
    };
  }, [latestId, setState]);
  return workerRef;
}

function stateFrom(response: WorkerResponse): SearchState {
  return response.type === "progress" ? { status: "searching", filesScanned: response.filesScanned } : { status: "done", outcome: response.outcome };
}
