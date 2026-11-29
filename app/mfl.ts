// MyFantasyLeague player-page links. www.myfantasyleague.com redirects to the
// league's own MFL server, so the link does not depend on which one hosts it.
// Anything that is not a numeric ID renders as no link.

const numericId = /^\d{1,10}$/;

export function mflPlayerUrl(mflPlayerId: string | undefined, season: number | undefined, leagueId: string | undefined): string | undefined {
  const id = mflPlayerId?.trim();
  const league = leagueId?.trim();
  if (!id || !numericId.test(id) || !league || !numericId.test(league)) return undefined;
  if (season === undefined || !Number.isInteger(season) || season < 2000 || season > 2100) return undefined;
  return `https://www.myfantasyleague.com/${season}/player?L=${league}&P=${id}`;
}
