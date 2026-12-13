"use client";

import { useEffect, useId, useState } from "react";
import styles from "./MarkdownView.module.css";

type Diagram = { kind: "loading" } | { kind: "drawn"; svg: string } | { kind: "failed"; message: string };

/**
 * A ```mermaid block. mermaid is large, so it is downloaded only when a document
 * has one. securityLevel "strict" makes mermaid sanitize labels and drop click
 * handlers, so a diagram cannot run script.
 */
export function MermaidBlock({ code }: { code: string }) {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [diagram, setDiagram] = useState<Diagram>({ kind: "loading" });
  const themeKey = useThemeKey();

  useEffect(() => {
    let cancelled = false;
    drawDiagram(id, code).then((result) => {
      if (!cancelled) setDiagram(result);
    });
    return () => {
      cancelled = true;
    };
  }, [id, code, themeKey]);

  if (diagram.kind === "drawn") {
    // mermaid's own output, sanitized by it under securityLevel "strict".
    return <div className={styles.mermaid} dangerouslySetInnerHTML={{ __html: diagram.svg }} />;
  }
  return (
    <div className={styles.codeBlock}>
      {diagram.kind === "failed" && <p className={styles.mermaidError}>다이어그램을 그리지 못했습니다: {diagram.message}</p>}
      <pre className={styles.pre}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

async function drawDiagram(id: string, code: string): Promise<Diagram> {
  try {
    const { default: mermaid } = await import("mermaid");
    mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "base", themeVariables: themeColors() });
    const { svg } = await mermaid.render(id, code);
    return { kind: "drawn", svg };
  } catch (error) {
    return { kind: "failed", message: error instanceof Error ? error.message : String(error) };
  }
}

/** mermaid needs concrete colours, so the theme's variables are read at draw time. */
function themeColors(): Record<string, string> {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    background: read("--paper"),
    primaryColor: read("--sheet"),
    primaryTextColor: read("--ink"),
    primaryBorderColor: read("--pencil"),
    lineColor: read("--pencil"),
    secondaryColor: read("--marker"),
    tertiaryColor: read("--paper"),
    textColor: read("--ink"),
    fontFamily: "Pretendard, sans-serif",
  };
}

/** Changes when 설정 › 화면 switches theme or light/dark, so diagrams are redrawn in the new colours. */
function useThemeKey(): string {
  const [key, setKey] = useState("");
  useEffect(() => {
    const html = document.documentElement;
    const read = () => setKey(`${html.dataset.theme}:${html.dataset.scheme}`);
    read();
    const observer = new MutationObserver(read);
    observer.observe(html, { attributes: true, attributeFilter: ["data-theme", "data-scheme"] });
    return () => observer.disconnect();
  }, []);
  return key;
}
