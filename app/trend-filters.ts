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

// The snap-share windows the backend accepts: the last N games against the N
// before them. 3 is the default.
export const trendGameOptions = [3, 4, 5, 6, 7, 8];
export const defaultTrendGames = 3;

// snapWindowNote explains the model for the window a response used.
export function snapWindowNote(games: number, confirming: number): string {
  return `Compares each player's share of team defensive snaps in his last ${games} games with the ${games} before, which can reach back into last season. A rise counts when it is at least 10 points and at least ${confirming} of the ${games} recent games confirm it.`;
}
