import { LanguageDescription, type LanguageSupport } from "@codemirror/language";
import { languages } from "@codemirror/language-data";

// Every language in @codemirror/language-data; each parser is downloaded the
// first time a file or code block needs it.

export function languageForFile(fileName: string): LanguageDescription | null {
  return LanguageDescription.matchFilename(languages, fileName);
}

/** A markdown code fence's info string ("ts", "kotlin", "bash"). */
export function languageForFence(name: string): LanguageDescription | null {
  return name ? LanguageDescription.matchLanguageName(languages, name, true) : null;
}

export async function loadLanguage(description: LanguageDescription | null): Promise<LanguageSupport | null> {
  if (!description) return null;
  try {
    return await description.load();
  } catch {
    // No highlighting is better than no file.
    return null;
  }
}
