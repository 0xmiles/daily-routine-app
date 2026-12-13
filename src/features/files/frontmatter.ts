import { parse } from "yaml";

// The YAML block at the top of a markdown file, turned into rows for the
// property card. Values are shown, never interpreted: dates are reformatted from
// their written text (no time-zone shifts), everything else is shown as written.

export type FrontmatterValue =
  | { kind: "text"; text: string }
  | { kind: "date"; text: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "list"; items: string[] }
  | { kind: "nested"; fields: FrontmatterField[] }
  | { kind: "empty" };

export interface FrontmatterField {
  key: string;
  value: FrontmatterValue;
}

export type Frontmatter =
  | { kind: "fields"; title: string | null; fields: FrontmatterField[] }
  | { kind: "invalid"; raw: string };

const BLOCK = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/;
const NESTING_LIMIT = 3;

export function splitFrontmatter(source: string): { yaml: string | null; body: string } {
  const match = BLOCK.exec(source);
  if (!match) return { yaml: null, body: source };
  return { yaml: match[1] ?? "", body: source.slice(match[0].length) };
}

export function parseFrontmatter(yaml: string): Frontmatter {
  let data: unknown;
  try {
    data = parse(yaml);
  } catch {
    return { kind: "invalid", raw: yaml };
  }
  if (data === null || data === undefined) return { kind: "fields", title: null, fields: [] };
  if (!isPlainObject(data)) return { kind: "invalid", raw: yaml };

  const { title, ...rest } = data;
  const titleText = typeof title === "string" || typeof title === "number" ? String(title) : null;
  const fields = toFields(titleText === null ? data : rest, 0);
  return { kind: "fields", title: titleText, fields };
}

function toFields(data: Record<string, unknown>, depth: number): FrontmatterField[] {
  return Object.entries(data).map(([key, value]) => ({ key, value: toValue(value, depth) }));
}

function toValue(value: unknown, depth: number): FrontmatterValue {
  if (value === null || value === undefined || value === "") return { kind: "empty" };
  if (typeof value === "boolean") return { kind: "boolean", value };
  if (typeof value === "string") return textOrDate(value);
  if (Array.isArray(value)) return { kind: "list", items: value.map(describe) };
  if (isPlainObject(value) && depth < NESTING_LIMIT) return { kind: "nested", fields: toFields(value, depth + 1) };
  return { kind: "text", text: describe(value) };
}

function textOrDate(text: string): FrontmatterValue {
  const match = DATE.exec(text);
  if (!match) return { kind: "text", text };
  const [, year, month, day, hour, minute] = match;
  const date = `${year}년 ${Number(month)}월 ${Number(day)}일`;
  return { kind: "date", text: hour ? `${date} ${hour}:${minute}` : date };
}

function describe(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
