import type { Element, Root, RootContent } from "hast";
import { uniqueSlugs } from "../headings";

const HEADING = /^h[1-6]$/;

/** rehype plugin: gives every heading a GitHub-style id, for the table of contents and "#section" links. */
export function rehypeHeadingIds() {
  return (tree: Root) => {
    const headings = elementsMatching(tree, (element) => HEADING.test(element.tagName));
    const ids = uniqueSlugs(headings.map(textOf));
    headings.forEach((heading, index) => {
      heading.properties = { ...heading.properties, id: ids[index] };
    });
  };
}

export function textOf(node: Root | RootContent): string {
  if (node.type === "text") return node.value;
  if ("children" in node) return node.children.map(textOf).join("");
  return "";
}

function elementsMatching(node: Root | RootContent, test: (element: Element) => boolean): Element[] {
  const found: Element[] = node.type === "element" && test(node) ? [node] : [];
  if (!("children" in node)) return found;
  return found.concat(...node.children.map((child) => elementsMatching(child, test)));
}
