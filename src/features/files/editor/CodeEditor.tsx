"use client";

import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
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

interface MountedEditor {
  view: EditorView;
  setup: CodeEditorSetup;
}

/** Mount with `key={path}`: one editor per file keeps undo history per tab. */
export function CodeEditor({ path, text, onChange, cursorLine, onCursorUsed }: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  // Effects run in call order, so the view exists before the hooks below touch it.
  const editorRef = useEditorView(hostRef, text, onChange);
  useEditorLanguage(editorRef, path);
  useEffect(() => replaceDocumentIfChangedOnDisk(editorRef.current?.view ?? null, text), [editorRef, text]);
  useCursorJump(editorRef, cursorLine, onCursorUsed);
  return <div ref={hostRef} className={cx(styles.editor, syntax.syntax)} />;
}

/** Created once with the first text; later text arrives through replaceDocumentIfChangedOnDisk. */
function useEditorView(hostRef: RefObject<HTMLDivElement | null>, text: string, onChange: (text: string) => void) {
  const editorRef = useRef<MountedEditor | null>(null);
  const initialText = useRef(text);
  const reportChange = useEffectEvent((next: string) => onChange(next));

  useEffect(() => {
    const setup = codeEditorSetup((next) => reportChange(next));
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({ doc: initialText.current, extensions: setup.extensions }),
    });
    editorRef.current = { view, setup };
    return () => {
      view.destroy();
      editorRef.current = null;
    };
  }, [hostRef]);
  return editorRef;
}

function useEditorLanguage(editorRef: RefObject<MountedEditor | null>, path: string) {
  useEffect(() => {
    let cancelled = false;
    loadLanguage(languageForFile(baseName(path))).then((support) => {
      const editor = editorRef.current;
      if (cancelled || !support || !editor) return;
      editor.view.dispatch({ effects: editor.setup.language.reconfigure(support) });
    });
    return () => {
      cancelled = true;
    };
  }, [editorRef, path]);
}

function useCursorJump(editorRef: RefObject<MountedEditor | null>, cursorLine: number | null, onCursorUsed: () => void) {
  const markCursorUsed = useEffectEvent(() => onCursorUsed());
  useEffect(() => {
    const view = editorRef.current?.view;
    if (!view || cursorLine === null) return;
    moveCursorToLine(view, cursorLine);
    markCursorUsed();
  }, [editorRef, cursorLine]);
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
