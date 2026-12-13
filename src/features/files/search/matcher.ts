export interface PatternOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
}

export type SearchPattern = { kind: "ok"; regex: RegExp } | { kind: "error"; message: string } | { kind: "empty" };

export interface LineMatch {
  /** 1-based. */
  line: number;
  /** 0-based, in UTF-16 units of the line. */
  column: number;
  length: number;
  /** The line, cut around the match when it is long. */
  preview: string;
  /** Where the match starts in `preview`. */
  previewColumn: number;
}

/** `\b` only knows ASCII letters; these lookarounds also keep "메모" from matching inside "메모장". */
const WORD_START = "(?<![\\p{L}\\p{N}_])";
const WORD_END = "(?![\\p{L}\\p{N}_])";
const CONTEXT_BEFORE = 40;
const PREVIEW_LENGTH = 200;
const ELLIPSIS = "…";

export function buildSearchPattern(query: string, options: PatternOptions): SearchPattern {
  if (!query) return { kind: "empty" };
  const body = options.regex ? query : escapeRegExp(query);
  const source = options.wholeWord ? `${WORD_START}(?:${body})${WORD_END}` : body;
  try {
    return { kind: "ok", regex: new RegExp(source, options.caseSensitive ? "gu" : "giu") };
  } catch (error) {
    return { kind: "error", message: error instanceof Error ? error.message : String(error) };
  }
}

export function findLineMatches(text: string, regex: RegExp, limit: number): LineMatch[] {
  const matches: LineMatch[] = [];
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length && matches.length < limit; index++) {
    matches.push(...matchesInLine(lines[index], index + 1, regex, limit - matches.length));
  }
  return matches;
}

function matchesInLine(line: string, lineNumber: number, regex: RegExp, limit: number): LineMatch[] {
  const matches: LineMatch[] = [];
  for (const match of line.matchAll(regex)) {
    if (match[0].length > 0) matches.push(lineMatch(line, lineNumber, match.index, match[0].length));
    if (matches.length >= limit) break;
  }
  return matches;
}

function lineMatch(line: string, lineNumber: number, column: number, length: number): LineMatch {
  const start = Math.max(0, column - CONTEXT_BEFORE);
  const prefix = start > 0 ? ELLIPSIS : "";
  const preview = prefix + line.slice(start, start + PREVIEW_LENGTH);
  return { line: lineNumber, column, length, preview, previewColumn: column - start + prefix.length };
}

/** Only syntax characters: with the `u` flag any other escaped character ("\-") is an error. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
