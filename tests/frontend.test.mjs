import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("keeps the dashboard product-specific", async () => {
  const [page, layout] = await Promise.all([
    readFile(new URL("app/page.tsx", root), "utf8"),
    readFile(new URL("app/layout.tsx", root), "utf8"),
  ]);

  assert.match(page, /Dynasty FF/);
  assert.match(page, /Cut \/ keep/);
  assert.match(page, /Free agents/);
  assert.match(page, /Rookie board/);
  assert.match(page, /Draft day/);
  assert.match(page, /Cap relief target/);
  assert.match(layout, /Dynasty FF/);
  assert.doesNotMatch(page + layout, /Front Office/);
  assert.doesNotMatch(page, /codex-preview|SkeletonPreview/);
});

test("is configured for portable self-hosting", async () => {
  const [config, dockerfile, compose] = await Promise.all([
    readFile(new URL("next.config.ts", root), "utf8"),
    readFile(new URL("Dockerfile", root), "utf8"),
    readFile(new URL("compose.yaml", root), "utf8"),
  ]);

  assert.match(config, /output:\s*["']standalone["']/);
  assert.match(dockerfile, /USER nextjs/);
  assert.match(compose, /3000:3000/);
  await assert.rejects(access(new URL(".openai/hosting.json", root)));
});

test("uses Authentik PKCE and an authenticated API client", async () => {
  const [auth, callback, metadata, client, compose] = await Promise.all([
    readFile(new URL("app/auth.tsx", root), "utf8"),
    readFile(new URL("app/auth/callback/page.tsx", root), "utf8"),
    readFile(new URL("app/api/oidc-metadata/route.ts", root), "utf8"),
    readFile(new URL("app/api-client.ts", root), "utf8"),
    readFile(new URL("compose.yaml", root), "utf8"),
  ]);

  assert.match(auth, /response_type:\s*["']code["']/);
  assert.match(auth, /Bearer \$\{currentUser\.access_token\}/);
  assert.doesNotMatch(auth + client + compose, /client_secret/i);
  assert.match(callback, /completeSignIn/);
  assert.match(auth, /signinRedirectCallback/);
  assert.match(auth, /\/api\/oidc-metadata/);
  assert.match(metadata, /\.well-known\/openid-configuration/);
  assert.match(client, /\/v1\/snapshots\/latest/);
  assert.match(client, /\/v1\/analyze/);
  assert.match(client, /\/v1\/snapshots\/sync/);
  assert.match(client, /\/v1\/free-agents\/defensive-trends/);
  assert.match(compose, /NEXT_PUBLIC_API_BASE_URL/);
});

test("renders the live analysis instead of the original rookie mock", async () => {
  const [page, client] = await Promise.all([
    readFile(new URL("app/page.tsx", root), "utf8"),
    readFile(new URL("app/api-client.ts", root), "utf8"),
  ]);

  assert.match(page, /analyzeSnapshot/);
  assert.match(page, /rookie_board/);
  assert.match(page, /rookiePool === ["']offense["']/);
  assert.match(page, /rookiePool === ["']idp["']/);
  assert.match(page, /rookiePool === ["']overall["']/);
  assert.match(page, /Refresh/);
  assert.match(page, /syncSnapshot/);
  assert.match(page, /waitForNewSnapshot/);
  assert.match(page, /draft\.picks \?\? \[\]/);
  assert.match(page, /board\.offense\.candidates \?\? \[\]/);
  assert.doesNotMatch(page, /Jordyn Tyson|Makai Lemon|KC Concepcion/);
  assert.match(client, /analysis:\s*LiveAnalysis/);
});

// app/pfr.ts, app/mfl.ts, app/api-client.ts and app/trend-filters.ts have no imports, so they can be transpiled
// and loaded directly without relying on Node's TypeScript support.
async function loadModule(path) {
  const { default: ts } = await import("typescript");
  const source = await readFile(new URL(path, root), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const loadPfr = () => loadModule("app/pfr.ts");

test("builds Pro Football Reference game-log links for the latest season", async () => {
  const { pfrGamelogUrl } = await loadPfr();
  const base = "https://www.pro-football-reference.com/players";
  const cases = [
    ["BoetBr00", 2026, `${base}/B/BoetBr00/gamelog/2026/`],
    ["Ya-SRo00", 2026, `${base}/Y/Ya-SRo00/gamelog/2026/`],
    ["MasoR01", 2025, `${base}/M/MasoR01/gamelog/2025/`],
    ["vandJo00", 2026, `${base}/V/vandJo00/gamelog/2026/`],
    ["  WilsMa01 ", 2026, `${base}/W/WilsMa01/gamelog/2026/`],
  ];
  for (const [id, season, want] of cases) {
    assert.equal(pfrGamelogUrl(id, season), want, `${id} ${season}`);
  }
  const rejected = [
    [undefined, 2026], ["", 2026], ["Boet/Br00", 2026], ["javascript:alert(1)", 2026],
    ["Boet Br00", 2026], ["BoetBr", 2026], ["BoetBr00", undefined], ["BoetBr00", 2026.5], ["BoetBr00", 1900],
  ];
  for (const [id, season] of rejected) {
    assert.equal(pfrGamelogUrl(id, season), undefined, `${id} ${season} should not link`);
  }
});

test("links free-agent names to their PFR game log in a new tab", async () => {
  const [page, client] = await Promise.all([
    readFile(new URL("app/page.tsx", root), "utf8"),
    readFile(new URL("app/api-client.ts", root), "utf8"),
  ]);
  assert.match(client, /pfr_player_id\?: string/);
  assert.match(page, /pfrGamelogUrl\(trend\.pfr_player_id, trend\.latest_season\)/);
  assert.match(page, /target="_blank" rel="noopener noreferrer"/);
  assert.match(page, /<TrendPlayerName trend=\{trend\} \/>/);
});

test("sends the free-agent age and position filters to the trends API", async () => {
  const { defensiveFreeAgentTrends } = await loadModule("app/api-client.ts");
  const base = { games: 3, ageOp: "lt", positions: [], positionMode: "include" };
  const cases = [
    [{ ...base, games: 8 }, { games: "8" }],
    [{ ...base, age: 28 }, { age: "28", age_op: "lt", positions: null, position_mode: null, max_age: null }],
    [{ ...base }, { age: null, age_op: null, positions: null, position_mode: null }],
    [{ ...base, age: 30, ageOp: "gte" }, { age: "30", age_op: "gte" }],
    [{ ...base, positions: ["CB", "S"], positionMode: "exclude" }, { age: null, positions: "CB,S", position_mode: "exclude" }],
    [{ ...base, age: 25, ageOp: "lte", positions: ["DE"] }, { age: "25", age_op: "lte", positions: "DE", position_mode: "include" }],
  ];
  for (const [filters, want] of cases) {
    let requested;
    const fetcher = async (input) => {
      requested = new URL(input);
      return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
    };
    await defensiveFreeAgentTrends(fetcher, filters);
    assert.equal(requested.pathname, "/v1/free-agents/defensive-trends");
    assert.equal(requested.searchParams.get("limit"), "25");
    assert.equal(requested.searchParams.get("games"), String(filters.games));
    assert.equal(requested.searchParams.get("position_groups"), null);
    for (const [key, value] of Object.entries(want)) {
      assert.equal(requested.searchParams.get(key), value, `${JSON.stringify(filters)} ${key}`);
    }
  }
});

test("reads the free-agent age box", async () => {
  const { parseAge } = await loadModule("app/trend-filters.ts");
  for (const [text, want] of [["", undefined], ["  ", undefined], ["28", 28], [" 1 ", 1], ["60", 60]]) {
    assert.equal(parseAge(text), want, JSON.stringify(text));
  }
  for (const text of ["0", "61", "100", "2.5", "-3", "twenty", "28a"]) {
    assert.equal(parseAge(text), null, JSON.stringify(text));
  }
});

test("offers a 3-8 game snap-share window, defaulting to 3", async () => {
  const { trendGameOptions, defaultTrendGames, snapWindowNote } = await loadModule("app/trend-filters.ts");
  assert.deepEqual(trendGameOptions, [3, 4, 5, 6, 7, 8]);
  assert.equal(defaultTrendGames, 3);
  assert.match(snapWindowNote(5, 4), /last 5 games with the 5 before/);
  assert.match(snapWindowNote(5, 4), /at least 4 of the 5 recent games/);
  const page = await readFile(new URL("app/page.tsx", root), "utf8");
  assert.match(page, /aria-label="Snap-share games"/);
  assert.match(page, /defaultTrendFilters: TrendFilters = \{ games: defaultTrendGames,/);
  // The roster comparison follows the list's window.
  assert.match(page, /if \(next\.games !== previous\.games\) void loadRoster\(next\.games\)/);
  assert.match(page, /snapWindowNote\(data\.config\.recent_games, data\.config\.minimum_confirming_games\)/);
});

test("offers position chips with include/exclude and an age comparison on the free-agent view", async () => {
  const page = await readFile(new URL("app/page.tsx", root), "utf8");
  assert.match(page, /const trendPositions: TrendPosition\[\] = \["DE", "DT", "LB", "CB", "S"\]/);
  assert.match(page, /aria-label="Include or exclude positions"/);
  assert.match(page, /aria-label="Age comparison"/);
  for (const operator of ["lt", "lte", "gt", "gte"]) {
    assert.match(page, new RegExp(`value: "${operator}"`));
  }
  assert.match(page, /defaultTrendFilters: TrendFilters = \{ games: defaultTrendGames, age: 28, ageOp: "lt"/);
  assert.doesNotMatch(page, /positionGroup/);
});

test("builds MFL player links that MFL redirects to the league's server", async () => {
  const { mflPlayerUrl } = await loadModule("app/mfl.ts");
  assert.equal(mflPlayerUrl("16163", 2026, "79286"), "https://www.myfantasyleague.com/2026/player?L=79286&P=16163");
  assert.equal(mflPlayerUrl(" 16163 ", 2026, " 79286 "), "https://www.myfantasyleague.com/2026/player?L=79286&P=16163");
  for (const [id, season, league] of [
    [undefined, 2026, "79286"], ["", 2026, "79286"], ["WilsMa04", 2026, "79286"], ["16163&x=1", 2026, "79286"],
    ["16163", undefined, "79286"], ["16163", 1999, "79286"], ["16163", 2026.5, "79286"],
    ["16163", 2026, undefined], ["16163", 2026, "abc"],
  ]) {
    assert.equal(mflPlayerUrl(id, season, league), undefined, `${id} ${season} ${league} should not link`);
  }
});

test("asks for your defensive roster by league, season, franchise and window", async () => {
  const { defensiveRosterComparison, leagueCoordinates } = await loadModule("app/api-client.ts");
  let requested;
  await defensiveRosterComparison(async (input) => {
    requested = new URL(input);
    return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
  }, 6);
  assert.equal(requested.searchParams.get("games"), "6");
  assert.equal(requested.pathname, "/v1/roster/defensive-comparison");
  assert.equal(requested.searchParams.get("season"), String(leagueCoordinates.season));
  assert.equal(requested.searchParams.get("league_id"), leagueCoordinates.leagueId);
  assert.equal(requested.searchParams.get("franchise_id"), leagueCoordinates.franchiseId);
});

test("shows MFL links, season points and a roster comparison on the free-agent view", async () => {
  const [page, client] = await Promise.all([
    readFile(new URL("app/page.tsx", root), "utf8"),
    readFile(new URL("app/api-client.ts", root), "utf8"),
  ]);
  assert.match(client, /mfl_player_id\?: string/);
  assert.match(client, /season_points\?: SeasonPoints/);
  assert.match(page, /mflPlayerUrl\(trend\.mfl_player_id, season, leagueCoordinates\.leagueId\)/);
  assert.match(page, /title=\{`\$\{trend\.name\} on MyFantasyLeague \(opens in a new tab\)`\}>MFL<\/a>/);
  assert.match(page, /<th scope="col" className="num">Points<\/th>/);
  assert.match(page, /aria-expanded=\{open\}/);
  assert.match(page, /aria-label="Compare with"/);
  assert.match(page, /"Position group" : "Exact position"/);
  assert.match(page, /useState<CompareBy>\("group"\)/);
  assert.match(page, /next === "free-agents" && defensiveRoster\.status === "idle"\) void loadRoster\(trendFilters\.games\)/);
});
