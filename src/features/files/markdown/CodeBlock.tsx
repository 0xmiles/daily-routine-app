"use client";

import { useEffect, useState } from "react";
import { cx } from "@/ui/primitives";
import { highlightLines, type HighlightedSpan } from "../editor/highlighter";
import { languageForFence, loadLanguage } from "../editor/languages";
import syntax from "../syntax.module.css";
import styles from "./MarkdownView.module.css";

const COPIED_MS = 1500;

/** A fenced code block: highlighted once its language has loaded, plain until then. */
export function CodeBlock({ language, code }: { language: string; code: string }) {
  const [lines, setLines] = useState<HighlightedSpan[][] | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadLanguage(languageForFence(language)).then((support) => {
      if (!cancelled && support) setLines(highlightLines(code, support));
    });
    return () => {
      cancelled = true;
    };
  }, [language, code]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = () => {
    navigator.clipboard?.writeText(code).then(
      () => setCopied(true),
      () => {},
    );
  };

  return (
    <div className={styles.codeBlock}>
      {language && <span className={styles.codeLanguage}>{language}</span>}
      <button type="button" className={styles.copyButton} onClick={copy}>
        {copied ? "복사됨" : "복사"}
      </button>
      <pre className={cx(styles.pre, syntax.syntax)}>
        <code>{lines ? <Highlighted lines={lines} /> : code}</code>
      </pre>
    </div>
  );
}

function Highlighted({ lines }: { lines: HighlightedSpan[][] }) {
  return lines.map((spans, lineIndex) => (
    <span key={lineIndex}>
      {spans.map((span, spanIndex) =>
        span.className ? (
          <span key={spanIndex} className={span.className}>
            {span.text}
          </span>
        ) : (
          span.text
        ),
      )}
      {lineIndex < lines.length - 1 && "\n"}
    </span>
  ));
}
