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
  if (URL_SCHEME.test(href) || href.startsWith("//")) return null;
  const target = href.replace(/[?#].*$/, "");
  if (!target) return null;
  const decoded = decodeSafely(target);
  if (decoded === null) return null;

  const segments = decoded.startsWith("/") ? [] : parentPath(fromPath).split("/").filter(Boolean);
  for (const segment of decoded.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment !== "..") {
      segments.push(segment);
      continue;
    }
    if (segments.length === 0) return null;
    segments.pop();
  }
  return segments.length > 0 ? segments.join("/") : null;
}

function decodeSafely(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}
