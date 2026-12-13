import { highlightCode, tagHighlighter, tags } from "@lezer/highlight";
import type { LanguageSupport } from "@codemirror/language";

/**
 * Token → class name, shared by the editor and markdown code blocks so both
 * colour code the same way. The colours live in ../syntax.module.css.
 */
export const syntaxClasses = tagHighlighter([
  { tag: tags.keyword, class: "tok-keyword" },
  { tag: [tags.controlKeyword, tags.moduleKeyword, tags.definitionKeyword], class: "tok-keyword" },
  { tag: [tags.string, tags.special(tags.string), tags.character], class: "tok-string" },
  { tag: [tags.regexp, tags.escape], class: "tok-regexp" },
  { tag: [tags.number, tags.bool, tags.null, tags.atom, tags.constant(tags.variableName)], class: "tok-constant" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], class: "tok-function" },
  { tag: [tags.typeName, tags.className, tags.namespace], class: "tok-type" },
  { tag: [tags.propertyName, tags.attributeName], class: "tok-property" },
  { tag: [tags.tagName, tags.macroName, tags.annotation], class: "tok-tag" },
  { tag: [tags.operator, tags.derefOperator], class: "tok-operator" },
  { tag: [tags.comment, tags.meta], class: "tok-comment" },
  { tag: tags.heading, class: "tok-heading" },
  { tag: [tags.link, tags.url], class: "tok-link" },
  { tag: tags.emphasis, class: "tok-emphasis" },
  { tag: tags.strong, class: "tok-strong" },
  { tag: tags.strikethrough, class: "tok-strike" },
  { tag: tags.inserted, class: "tok-inserted" },
  { tag: tags.deleted, class: "tok-deleted" },
  { tag: tags.invalid, class: "tok-invalid" },
]);

export interface HighlightedSpan {
  text: string;
  className: string;
}

/** Splits `code` into coloured spans; one entry per line. */
export function highlightLines(code: string, language: LanguageSupport): HighlightedSpan[][] {
  const lines: HighlightedSpan[][] = [[]];
  const tree = language.language.parser.parse(code);
  highlightCode(
    code,
    tree,
    syntaxClasses,
    (text, className) => lines[lines.length - 1].push({ text, className }),
    () => lines.push([]),
  );
  return lines;
}
