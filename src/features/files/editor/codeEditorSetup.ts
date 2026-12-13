import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, foldGutter, foldKeymap, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { syntaxClasses } from "./highlighter";

const MONO = 'ui-monospace, "SF Mono", Menlo, "D2Coding", monospace';

/** Colours come from the app theme's CSS variables, so the editor follows 설정 › 화면. */
const editorTheme = EditorView.theme({
  "&": { height: "100%", color: "var(--ink)", backgroundColor: "var(--paper)", fontSize: "13.5px" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: MONO, lineHeight: "1.6" },
  ".cm-content": { caretColor: "var(--ink)", paddingBottom: "40vh" },
  ".cm-cursor": { borderLeftColor: "var(--ink)" },
  ".cm-gutters": { backgroundColor: "var(--paper)", color: "var(--pencil)", border: "none" },
  ".cm-activeLine, .cm-activeLineGutter": {
    backgroundColor: "color-mix(in srgb, var(--marker) 35%, transparent)",
  },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
    backgroundColor: "color-mix(in srgb, var(--sky) 30%, transparent) !important",
  },
  ".cm-selectionMatch": { backgroundColor: "color-mix(in srgb, var(--lemon) 30%, transparent)" },
  ".cm-searchMatch": { backgroundColor: "color-mix(in srgb, var(--marker) 70%, transparent)" },
  ".cm-searchMatch-selected": { backgroundColor: "color-mix(in srgb, var(--tangerine) 45%, transparent)" },
  ".cm-matchingBracket": { backgroundColor: "color-mix(in srgb, var(--aqua) 30%, transparent)" },
  ".cm-panels": { backgroundColor: "var(--sheet)", color: "var(--ink)", borderColor: "var(--rule)" },
  ".cm-panel input, .cm-panel button": { fontSize: "13px" },
  ".cm-foldGutter span": { color: "var(--pencil)" },
});

export interface CodeEditorSetup {
  /** Swapped in once the file's language has loaded. */
  language: Compartment;
  extensions: Extension[];
}

export function codeEditorSetup(onDocumentChange: (text: string) => void): CodeEditorSetup {
  const language = new Compartment();
  const extensions = [
    lineNumbers(),
    foldGutter(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    drawSelection(),
    indentOnInput(),
    bracketMatching(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    search({ top: true }),
    syntaxHighlighting(syntaxClasses),
    language.of([]),
    EditorState.tabSize.of(4),
    keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, ...foldKeymap, indentWithTab]),
    editorTheme,
    EditorView.updateListener.of((update) => {
      // sliceDoc joins lines with the configured lineSeparator; doc.toString() always uses "\n".
      if (update.docChanged) onDocumentChange(update.state.sliceDoc());
    }),
  ];
  return { language, extensions };
}
