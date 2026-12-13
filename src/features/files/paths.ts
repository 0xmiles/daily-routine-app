// Paths inside the opened folder: "/"-separated, relative to the folder's root,
// with no leading "/" ("" is the root itself).

export function joinPath(directory: string, name: string): string {
  return directory ? `${directory}/${name}` : name;
}

export function parentPath(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

export function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** Lower-cased extension without the dot; "" for dotfiles (".gitignore") and names without one. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * The folder path a link or image source in the file at `fromPath` points to.
 * Null for URLs, same-page anchors, and targets outside the opened folder, so a
 * document can never reach past the folder the person picked.
 */
export function resolveRelativePath(fromPath: string, href: string): string | null {
  const target = linkTarget(href);
  if (target === null) return null;
  const base = target.startsWith("/") ? [] : parentPath(fromPath).split("/").filter(Boolean);
  const segments = applySegments(base, target.split("/"));
  return segments && segments.length > 0 ? segments.join("/") : null;
}

/** The decoded path part of a link, or null when the link is a URL, an anchor, or badly encoded. */
function linkTarget(href: string): string | null {
  if (URL_SCHEME.test(href) || href.startsWith("//")) return null;
  const target = href.replace(/[?#].*$/, "");
  return target ? decodeSafely(target) : null;
}

/** Null once ".." climbs above the folder root. */
function applySegments(base: string[], steps: string[]): string[] | null {
  const segments = [...base];
  for (const step of steps) {
    if (step === "" || step === ".") continue;
    if (step !== "..") segments.push(step);
    else if (segments.pop() === undefined) return null;
  }
  return segments;
}

function decodeSafely(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}
