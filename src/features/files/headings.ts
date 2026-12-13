// Heading ids for the table of contents and "#section" links, following
// GitHub's README anchors so links written for GitHub keep working here.

const FALLBACK_SLUG = "section";

export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

export function uniqueSlugs(texts: readonly string[]): string[] {
  const timesSeen = new Map<string, number>();
  return texts.map((text) => {
    const slug = slugify(text) || FALLBACK_SLUG;
    const count = timesSeen.get(slug) ?? 0;
    timesSeen.set(slug, count + 1);
    return count === 0 ? slug : `${slug}-${count}`;
  });
}
