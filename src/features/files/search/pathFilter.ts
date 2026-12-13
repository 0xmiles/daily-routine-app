import ignore from "ignore";
import picomatch from "picomatch";
import { baseName } from "../paths";

/** Folders search never enters, whatever the filters say: they are huge and rarely what you mean. */
const ALWAYS_SKIPPED_FOLDERS: ReadonlySet<string> = new Set([".git", "node_modules"]);

export interface PathFilterInput {
  /** The opened folder's root .gitignore ("" when there is none). */
  gitignore: string;
  /** Comma-separated globs; empty means every file. */
  include: string;
  /** Comma-separated globs. */
  exclude: string;
}

export interface PathFilter {
  skipsDirectory(path: string): boolean;
  includesFile(path: string): boolean;
}

export function createPathFilter({ gitignore, include, exclude }: PathFilterInput): PathFilter {
  const ignored = ignore().add(gitignore);
  const included = globMatcher(include);
  const excluded = globMatcher(exclude);
  return {
    skipsDirectory: (path) =>
      ALWAYS_SKIPPED_FOLDERS.has(baseName(path)) || ignored.ignores(`${path}/`) || (excluded?.(path) ?? false),
    includesFile: (path) => !ignored.ignores(path) && !(excluded?.(path) ?? false) && (included?.(path) ?? true),
  };
}

/**
 * Like VS Code's "files to include": a pattern without "/" ("*.kt") matches at
 * any depth; one with "/" ("test/**") is read from the folder root.
 */
function globMatcher(list: string): ((path: string) => boolean) | null {
  const patterns = list
    .split(",")
    .map((pattern) => pattern.trim())
    .filter(Boolean)
    .map((pattern) => (pattern.includes("/") ? pattern.replace(/^\.?\//, "") : `**/${pattern}`));
  return patterns.length > 0 ? picomatch(patterns, { dot: true }) : null;
}
