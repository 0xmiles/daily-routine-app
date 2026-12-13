"use client";

import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useEffect, useEffectEvent, useRef } from "react";
import { cx } from "@/ui/primitives";
import { baseName } from "../paths";
import syntax from "../syntax.module.css";
import { codeEditorSetup, type CodeEditorSetup } from "./codeEditorSetup";
import { languageForFile, loadLanguage } from "./languages";
import styles from "./CodeEditor.module.css";

export interface CodeEditorProps {
  path: string;
  text: string;
  onChange(text: string): void;
  /** Put the cursor on this 1-based line, then call onCursorUsed. */
  cursorLine: number | null;
  onCursorUsed(): void;
}

/** Mount with `key={path}`: one editor per file keeps undo history per tab. */
export function CodeEditor({ path, text, onChange, cursorLine, onCursorUsed }: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const setupRef = useRef<CodeEditorSetup | null>(null);
  const initialText = useRef(text);
  const reportChange = useEffectEvent((next: string) => onChange(next));

  useEffect(() => {
    const setup = codeEditorSetup((next) => reportChange(next));
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({ doc: initialText.current, extensions: setup.extensions }),
    });
    viewRef.current = view;
    setupRef.current = setup;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadLanguage(languageForFile(baseName(path))).then((support) => {
      const view = viewRef.current;
      if (cancelled || !support || !view || !setupRef.current) return;
      view.dispatch({ effects: setupRef.current.language.reconfigure(support) });
    });
    return () => {
      cancelled = true;
    };
  }, [path]);

  useEffect(() => replaceDocumentIfChangedOnDisk(viewRef.current, text), [text]);

  const markCursorUsed = useEffectEvent(() => onCursorUsed());
  useEffect(() => {
    const view = viewRef.current;
    if (!view || cursorLine === null) return;
    moveCursorToLine(view, cursorLine);
    markCursorUsed();
  }, [cursorLine]);

  return <div ref={hostRef} className={cx(styles.editor, syntax.syntax)} />;
}

/** Typing already updated the document; only a reload from disk makes them differ. */
function replaceDocumentIfChangedOnDisk(view: EditorView | null, text: string) {
  if (!view || view.state.doc.toString() === text) return;
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
}

function moveCursorToLine(view: EditorView, lineNumber: number) {
  const line = view.state.doc.line(Math.min(Math.max(lineNumber, 1), view.state.doc.lines));
  view.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: "center" }) });
  view.focus();
}
