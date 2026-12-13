import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createFakeFolder } from "../fs/fakeHandles";
import { MarkdownView } from "./MarkdownView";

function renderMarkdown(source: string, onOpenFile = vi.fn()) {
  const folder = createFakeFolder({ "docs/guide.md": source, "docs/other.md": "# Other" });
  const view = render(<MarkdownView root={folder.root} path="docs/guide.md" source={source} onOpenFile={onOpenFile} />);
  return { ...view, onOpenFile };
}

describe("MarkdownView", () => {
  it("shows frontmatter as a property card instead of text", () => {
    renderMarkdown("---\ntitle: 주간 회고\ndate: 2026-12-13\ntags: [retro, weekly]\n---\n# 본문");
    const card = screen.getByRole("region", { name: "frontmatter" });
    expect(card.textContent).toContain("주간 회고");
    expect(card.textContent).toContain("2026년 12월 13일");
    expect(screen.getByText("retro")).toBeTruthy();
    expect(screen.queryByText(/title:/)).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "본문" })).toBeTruthy();
  });

  it("says when frontmatter cannot be read", () => {
    renderMarkdown("---\ntitle: [oops\n---\nbody");
    expect(screen.getByText("frontmatter를 읽지 못했습니다.")).toBeTruthy();
  });

  it("renders GitHub tables and task lists", () => {
    const { container } = renderMarkdown("| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] done\n- [ ] todo");
    expect(screen.getByRole("table")).toBeTruthy();
    expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(2);
  });

  it("gives headings GitHub-style ids", () => {
    renderMarkdown("# Setup\n## 설치 방법\n## Setup");
    expect(screen.getByRole("heading", { level: 1 }).getAttribute("id")).toBe("setup");
    const [install, again] = screen.getAllByRole("heading", { level: 2 });
    expect(install.getAttribute("id")).toBe("설치-방법");
    expect(again.getAttribute("id")).toBe("setup-1");
  });

  it("removes script, event handlers and javascript: links from raw HTML", () => {
    const { container } = renderMarkdown(
      '<script>window.hacked = true</script>\n\n<img src="x.png" onerror="window.hacked = true">\n\n<a href="javascript:alert(1)">click</a>\n\n<details><summary>more</summary>hidden</details>',
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.innerHTML).not.toContain("onerror");
    expect(container.innerHTML).not.toContain("javascript:");
    expect(screen.getByText("more")).toBeTruthy();
  });

  it("opens relative markdown links in a tab and keeps external links outside", async () => {
    const { onOpenFile } = renderMarkdown("[other](./other.md#intro) [site](https://example.com) [escape](../../x.md)");
    await userEvent.click(screen.getByText("other"));
    expect(onOpenFile).toHaveBeenCalledWith("docs/other.md");
    expect(screen.getByText("site").closest("a")?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByText("escape").closest("a")?.hasAttribute("href")).toBe(false);
  });

  it("renders math with KaTeX", () => {
    const { container } = renderMarkdown("Euler: $e^{i\\pi} + 1 = 0$");
    expect(container.querySelector(".katex")).not.toBeNull();
  });

  it("shows fenced code with a copy button", async () => {
    renderMarkdown("```ts\nconst answer = 42;\n```");
    expect(screen.getByRole("button", { name: "복사" })).toBeTruthy();
    await waitFor(() => expect(screen.getByText("const answer = 42;", { exact: false })).toBeTruthy());
  });

  it("jumps to a footnote even though the sanitizer prefixed its id", async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    const { container } = renderMarkdown("Claim[^1]\n\n[^1]: Source");
    const reference = container.querySelector<HTMLAnchorElement>("sup a");
    if (!reference) throw new Error(`no footnote reference in ${container.innerHTML}`);
    await userEvent.click(reference);
    expect(scrolled).toHaveBeenCalledTimes(1);
    expect((scrolled.mock.contexts[0] as HTMLElement).textContent).toContain("Source");
  });

  it("drops the old highlighting when a reloaded code block changes", async () => {
    const folder = createFakeFolder({ "a.md": "" });
    const view = (source: string) => <MarkdownView root={folder.root} path="a.md" source={source} onOpenFile={() => {}} />;
    const { container, rerender } = render(view("```ts\nconst answer = 42;\n```"));
    await waitFor(() => expect(container.querySelector("pre [class*=tok-]")).not.toBeNull());
    rerender(view("```\nplain words\n```"));
    expect(container.querySelector("pre")?.textContent?.trim()).toBe("plain words");
  });
});
