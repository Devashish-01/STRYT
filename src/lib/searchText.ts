/** A typed search as it is run, remembered and saved: no leading, trailing or repeated spaces. */
export function normalizeSearchText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
