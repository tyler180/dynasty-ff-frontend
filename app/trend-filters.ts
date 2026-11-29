// Free-agent trend filter helpers. No imports, so tests can load this file directly.

// parseAge reads the age box: undefined for blank (any age), a whole number
// 1-60, or null when the text is not a usable age.
export function parseAge(text: string): number | undefined | null {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  if (!/^\d{1,2}$/.test(trimmed)) return null;
  const age = Number(trimmed);
  return age >= 1 && age <= 60 ? age : null;
}
