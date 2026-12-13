"use client";

import { useEffect, useState, type RefObject } from "react";
import { cx } from "@/ui/primitives";
import styles from "./MarkdownView.module.css";

export interface Heading {
  id: string;
  text: string;
  level: number;
}

/** A heading counts as "being read" once its top passes this far below the top of the pane. */
const READING_LINE_PX = 32;

/** h1–h3 of the rendered document, read after each render of `body`. */
export function useHeadings(scrollerRef: RefObject<HTMLElement | null>, body: string): Heading[] {
  const [headings, setHeadings] = useState<Heading[]>([]);
  useEffect(() => {
    const elements = scrollerRef.current?.querySelectorAll<HTMLElement>("article h1[id], article h2[id], article h3[id]");
    const found = Array.from(elements ?? [], (element) => ({
      id: element.id,
      text: element.textContent ?? "",
      level: Number(element.tagName.slice(1)),
    }));
    // The headings only exist once react-markdown has rendered into the DOM.
    setHeadings(found);
  }, [scrollerRef, body]);
  return headings;
}

export interface TableOfContentsProps {
  headings: Heading[];
  scrollerRef: RefObject<HTMLElement | null>;
  onJump(id: string): void;
}

/** Shown at 1200px and wider (CSS). */
export function TableOfContents({ headings, scrollerRef, onJump }: TableOfContentsProps) {
  const activeId = useActiveHeading(scrollerRef, headings);
  if (headings.length === 0) return null;
  const topLevel = Math.min(...headings.map((heading) => heading.level));
  return (
    <nav className={styles.toc} aria-label="목차">
      <p className={styles.tocTitle}>목차</p>
      {headings.map((heading) => (
        <button
          key={heading.id}
          type="button"
          className={cx(styles.tocItem, heading.id === activeId && styles.tocActive)}
          style={{ paddingInlineStart: `${(heading.level - topLevel) * 12 + 8}px` }}
          aria-current={heading.id === activeId ? "location" : undefined}
          onClick={() => onJump(heading.id)}
        >
          {heading.text}
        </button>
      ))}
    </nav>
  );
}

function useActiveHeading(scrollerRef: RefObject<HTMLElement | null>, headings: Heading[]): string | null {
  const [activeId, setActiveId] = useState<string | null>(null);
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || headings.length === 0) return;
    const update = () => setActiveId(headingAtTop(scroller, headings));
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    return () => scroller.removeEventListener("scroll", update);
  }, [scrollerRef, headings]);
  return activeId;
}

function headingAtTop(scroller: HTMLElement, headings: Heading[]): string | null {
  const top = scroller.getBoundingClientRect().top + READING_LINE_PX;
  let current: string | null = headings[0]?.id ?? null;
  for (const heading of headings) {
    const element = elementWithId(scroller, heading.id);
    if (element && element.getBoundingClientRect().top <= top) current = heading.id;
  }
  return current;
}

/** Looked up inside the document only: a heading named "Main" must not find the app's own #main. */
export function elementWithId(container: HTMLElement, id: string): HTMLElement | undefined {
  return Array.from(container.querySelectorAll<HTMLElement>("[id]")).find((element) => element.id === id);
}
