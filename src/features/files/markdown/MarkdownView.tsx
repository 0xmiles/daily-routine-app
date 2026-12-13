"use client";

import "katex/dist/katex.min.css";
import type { Element } from "hast";
import { createContext, use, useMemo, useRef, type ReactNode, type RefObject } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { parseFrontmatter, splitFrontmatter } from "../frontmatter";
import type { DirectoryHandle } from "../fs/handles";
import { resolveRelativePath } from "../paths";
import { CodeBlock } from "./CodeBlock";
import { FrontmatterCard } from "./FrontmatterCard";
import { rehypeHeadingIds, textOf } from "./headingIds";
import { LocalImage } from "./LocalImage";
import { MermaidBlock } from "./MermaidBlock";
import { SANITIZED_ID_PREFIX, sanitizeSchema } from "./sanitizeSchema";
import { elementWithId, TableOfContents, useHeadings } from "./TableOfContents";
import styles from "./MarkdownView.module.css";

export interface MarkdownViewProps {
  root: DirectoryHandle;
  /** The file's path in the folder; relative links and images resolve against it. */
  path: string;
  source: string;
  onOpenFile(path: string): void;
}

const remarkPlugins = [remarkGfm, remarkMath];
// Raw HTML is parsed, then cleaned, before anything else touches it.
const rehypePlugins = [
  rehypeRaw,
  [rehypeSanitize, sanitizeSchema],
  rehypeHeadingIds,
  [rehypeKatex, { trust: false, throwOnError: false, strict: "ignore" }],
] as const;

const EXTERNAL_URL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

export function MarkdownView({ root, path, source, onOpenFile }: MarkdownViewProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { yaml, body } = splitFrontmatter(source);
  const frontmatter = yaml === null ? null : parseFrontmatter(yaml);
  const headings = useHeadings(scrollerRef, body);

  const context = useMemo<LinkContext>(
    () => ({ root, path, onOpenFile, jumpTo: (id) => jumpToHeading(scrollerRef, id) }),
    [root, path, onOpenFile],
  );

  return (
    <div ref={scrollerRef} className={styles.scroller}>
      <div className={styles.layout}>
        <article className={styles.document}>
          {frontmatter && <FrontmatterCard frontmatter={frontmatter} />}
          <LinkContextProvider value={context}>
            <ReactMarkdown
              remarkPlugins={remarkPlugins}
              rehypePlugins={rehypePlugins as unknown as Parameters<typeof ReactMarkdown>[0]["rehypePlugins"]}
              components={components}
            >
              {body}
            </ReactMarkdown>
          </LinkContextProvider>
        </article>
        <TableOfContents headings={headings} scrollerRef={scrollerRef} onJump={context.jumpTo} />
      </div>
    </div>
  );
}

/** Ids from the document itself (footnotes, raw HTML) carry the sanitizer's prefix; heading ids are added after it. */
function jumpToHeading(scrollerRef: RefObject<HTMLElement | null>, id: string) {
  const scroller = scrollerRef.current;
  if (!scroller) return;
  const target = elementWithId(scroller, id) ?? elementWithId(scroller, `${SANITIZED_ID_PREFIX}${id}`);
  target?.scrollIntoView({ block: "start" });
}

interface LinkContext {
  root: DirectoryHandle;
  path: string;
  onOpenFile(path: string): void;
  jumpTo(id: string): void;
}

// Components are module constants and read the document's context, so
// react-markdown never sees new component types and never remounts code blocks or diagrams.
const LinkContextValue = createContext<LinkContext | null>(null);
const LinkContextProvider = LinkContextValue.Provider;

function useLinkContext(): LinkContext {
  const context = use(LinkContextValue);
  if (!context) throw new Error("MarkdownView components need a LinkContext");
  return context;
}

const components: Components = {
  a: ({ href, children }) => <MarkdownLink href={href}>{children}</MarkdownLink>,
  img: ({ src, alt, title, width, height }) => (
    <MarkdownImage src={typeof src === "string" ? src : undefined} alt={alt ?? ""} title={title} width={width} height={height} />
  ),
  pre: ({ node, children }) => <FencedCode node={node}>{children}</FencedCode>,
};

function MarkdownLink({ href, children }: { href?: string; children: ReactNode }) {
  const context = useLinkContext();
  if (!href) return <a>{children}</a>;
  if (href.startsWith("#")) {
    const jump = (event: React.MouseEvent) => {
      event.preventDefault();
      context.jumpTo(decodeURIComponent(href.slice(1)));
    };
    return <a href={href} onClick={jump}>{children}</a>;
  }
  if (EXTERNAL_URL.test(href)) {
    return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
  }
  const target = resolveRelativePath(context.path, href);
  if (!target) return <a title="열린 폴더 밖을 가리키는 링크입니다">{children}</a>;
  const open = (event: React.MouseEvent) => {
    event.preventDefault();
    context.onOpenFile(target);
  };
  return <a href={href} onClick={open}>{children}</a>;
}

interface MarkdownImageProps {
  src?: string;
  alt: string;
  title?: string;
  width?: string | number;
  height?: string | number;
}

function MarkdownImage({ src, alt, title, width, height }: MarkdownImageProps) {
  const context = useLinkContext();
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) {
    // eslint-disable-next-line @next/next/no-img-element -- any host a README links to; next/image needs a fixed list
    return <img src={src} alt={alt} title={title} width={width} height={height} loading="lazy" />;
  }
  const target = resolveRelativePath(context.path, src);
  if (!target) return null;
  return <LocalImage root={context.root} path={target} alt={alt} title={title} width={width} height={height} />;
}

function FencedCode({ node, children }: { node?: Element; children: ReactNode }) {
  const code = node?.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
  if (!code) return <pre>{children}</pre>;
  const classes = Array.isArray(code.properties.className) ? code.properties.className.map(String) : [];
  const language = classes.find((name) => name.startsWith("language-"))?.slice("language-".length) ?? "";
  const text = textOf(code).replace(/\n$/, "");
  if (language === "mermaid") return <MermaidBlock code={text} />;
  return <CodeBlock language={language} code={text} />;
}
