# CS2 data providers

What each CS2 data provider offers, on what terms, and what it would mean for PCesports' data job. Most of this was
researched for Project Wingman, a live AI co-commentator for CS2 that closed in December 2026 because live match data
couldn't be had easily. It comes from two reports in Wingman's repository (`maxorlovsky/project-wingman`, private):
`PROVIDER-ACCESS.md` (P8), whose sources were all fetched on **2026-09-26** without an account, and
`GSI-FEASIBILITY.md` (P9), written 2026-09-26 to 10-03. A date next to a link is the source's own date where it
gives one. This file grants nothing: PCesports holds no access to any provider but PandaScore's free plan.

**Check before relying on it** marks what may have changed since September 2026 and nobody has read since: prices,
plans, terms, endpoints and limits. Facts that PCesports' own report, `docs/feasibility/cs2-data-and-vods.md` ("the
November report" below), read again on 2026-11-08 say so. That report also holds the owner's decisions on the
match-data source.

## Summary

| Provider | What it gives | Access for PCesports | Verdict |
|---|---|---|---|
| PandaScore Fixtures (free) | Schedules, results, tiers, teams; no live data, no map names or per-map scores | The owner's token, in use | **In use** (owner decision, 2026-11-08) |
| PandaScore paid plans | Post-match details (Historical); live frames and events (Live Basic, Live Pro) | Paid, owner decision | Not needed for a site that shows finished matches |
| GRID Open Access | CS2 data from select tournaments; live or historical is unclear | Not offered on GRID's pages; only GRID can say | An owner question to GRID, with terms that may rule it out |
| GRID commercial | Live CS2 data | Custom-priced sales enquiry | Not needed |
| HLTV | Everything | Terms forbid scraping and similar sites | **Ruled out** |
| Steam Web API | No documented pro-match data | - | **Not a source** |
| Valve Game State Integration | Live state from a CS2 client the viewer runs | Needs a CS2 client | **Not usable server-side** |

## PandaScore

**What PCesports uses.** The free Fixtures plan, through the data job (`README.md`, "Data job"; the API client is
`app/domains/matches/pandascore.ts`): every 15-minute run reads `/csgo/matches` for the window from 3 days back to
14 ahead, about 5 requests, some 20 an hour of the plan's 1,000. Those matches also keep the Watch rating's year of
tier s and a results current. `/csgo/tournaments` and `/csgo/matches/past` fill that year: about 12 requests on a first
run, then only a gap, when the last good read is older than the window (the job off, or its reads failing, for
over 3 days). The daily recap check reads `/csgo/tournaments` alone, one page per
100 tournaments. Every page with its data credits "Source: PandaScore". The November report measured the free plan
against Liquipedia (same 69 tier-1 matches, results final within 30 minutes) and records the terms risk the owner
accepted.

**Plans** ([pricing](https://pandascore.co/pricing), undated, read 2026-09-26; the Fixtures limit and the Historical
price read again in November, the rest: **check before relying on it**):

- Fixtures: *"0€ per videogame per month"*: static, calendar and pre-match data, 1,000 requests an hour. The terms
  list results under the paid Historical plan, although the free API returns them (the November report, section 6).
- Historical: from €400 per videogame per month: post-match results and details by match.
- Live Basic: *"From 1000€ per videogame per month"*: dedicated WebSockets, stream-synced frames, limited statistics,
  a Live Replay API.
- Live Pro: *"Contact Us"*: all statistics and the play-by-play events feed.
- One-month contracts, cancel or change at any time, 10% off annual plans. No trial, hobby, student or non-commercial
  offer was found.

**Live data** ([WebSockets overview](https://developers.pandascore.co/docs/websockets-overview), 2026-07-06;
[plan reference](https://developers.pandascore.co/docs/plan-reference.md), 2026-08-18;
[CS data sample](https://developers.pandascore.co/docs/data-sample-csgo.md), 2025-09-16). **Check before relying on
it.**

- Live Basic frames are a *"snapshot of all the game data points, taken every 2 seconds"*: map, round, round-relative
  time in whole seconds, bomb planted, paused, finished; team round score, score and side; player kills, deaths,
  economy and alive state.
- Live Pro adds player HP and weapons, and the events feed: kills (killer, victim, weapon, round), round start and
  end, each with an id and a millisecond timestamp. No positions are documented.
- *"This data is in sync with public live streams"*. Low latency is a separate product, for internal use only.
- Coverage is per tournament, where its `live_supported` is `true`; no list of CS2 live tournaments was found.
- Paid plans: 10,000 requests an hour, at most 3 simultaneous connections per match
  ([rate limits](https://developers.pandascore.co/docs/rate-and-connections-limits), 2025-09-16).

**Terms** ([terms and conditions](https://www.pandascore.co/terms-and-condition), undated). The November report quotes
the relevant clauses, read 2026-11-08; the points that matter here:

- they address *"any professional, to the exclusion of any consumer as well as any non-professional"* (1.1), and
  grant rights *"By taking out a Subscription and paying its price"* (6.2), while the free plan costs nothing. Both
  are in the terms risk the owner accepted (the November report, section 6, decision 1);
- reproduction is allowed *"only on its website, for information purposes, and to the exclusion of any marketing of
  said data"* (6.3), with the "Source: PandaScore" credit;
- raw data *"may not be transferred as is, for free or for consideration, to any third party"* (6.4);
- on termination the customer *"will immediately cease all use of the PandaScore database as well as all the data it
  has had access to"* (6.5). Data kept from a cancelled paid month can't stay on the site.

**For the data job:** nothing to change. A paid plan would add detail PCesports doesn't show; live data would add
nothing to a static site that shows only what has been played, and would bring spoilers closer to the page.

## GRID

Everything in this section was read on 2026-09-26, except where it says November: **check before relying on
it.**

**Open Access** is not offered on GRID's pages. `https://grid.gg/open-access/`, `/get-access/` and
`/open-access-application-form/` answer HTTP 308 to `https://grid.gg/plans/`: *"Every plan on this page is commercial
and custom-priced to the use case."* (2026-09-26, and again on 2026-11-08 for `/open-access/`). GRID's site is being
rebuilt (its terms pages were placeholders), so the redirect may be temporary.

- **Eligibility:** the programme page,
  [What is GRID Open Access?](https://grid.gg/resources/newsroom/what-is-grid-open-access/) (2024-05-14), offers
  *"official historical esports match data (as opposed to live esports match data, available only to commercial
  partners) from select Counter-Strike 2 and Dota2 tournaments"*. The eligibility once quoted as "independent
  developers, fans, students and pre-revenue projects" was found on no page. Whether GRID still takes applications,
  its rules, its review time and the covered tournaments are unknown without asking GRID.
- **Live or historical:** GRID's sources conflict. The 2024 page says historical only. The docs' `series-state` article
  (2025-10-08) puts the Open Access URL under `/live-data-feed/` and describes state that *"changes over time while the
  series is ongoing"*, synchronized with the official broadcast. The 2022 terms (below) describe Series State as a live
  series' current state, delayed to the broadcast: *"the User therefore will never be provided with real time live
  Data Assets"*.
- **Endpoints** (docs read through GRID's content API, `https://content.grid.gg/documentation/graphql`, with each
  article's update date). Open Access has its own hosts: Central Data (series, teams, players),
  `https://api-op.grid.gg/central-data/graphql`; Series State, `.../live-data-feed/series-state/graphql`; Stats Feed,
  `.../statistics-feed/graphql` (all 2025-10-08). Each answers `UNAUTHENTICATED` without a key, so they exist. Series
  Events, the live event stream, *"is not included in the Open Access program"* (2026-01-08). File Download is
  documented only on the full-access host (2025-12-04).
- **What Series State holds** (schema only, never seen in a payload; `api-reference-series-state-api`, 2026-09-22): per
  game (map), each team's score, side and win; per round, the winner, sides and kills; per player, kills, deaths,
  money, inventory and more. *"The state at the end of the series remains accessible"*.
- **Limits:** *"40 requests per minute for Closed Platform and 20 requests per minute for Open Platform"*
  (`graph-ql`, 2025-12-04); the 2022 terms said 10 a minute for Series State. A key goes in an `x-api-key` header and is
  issued by GRID support.
- **Terms:** the only ones found are the
  [Terms of Service for GRID Open Data Platform (Early Access Stage)](https://cdn.grid.gg/gridgg/GRID_Open_Data_Platform_Agreement_05.04.2022.pdf)
  (April 2022). Free in early access, with the right to charge later (2.3.1); admission by invitation for a Purpose
  declared at registration; the licence lapses above €10,000 yearly revenue (4.3.3) and is *"limited, non-exclusive,
  temporary and non-transferable"* (4.2.1). Feeds, data and documentation are Confidential Information, not to be
  disclosed to third parties (6.1, 6.4.1), with a €10,000 penalty per breach (6.8). Whether these terms still govern
  new keys is unknown.

**Commercial** plans carry live CS2 data, custom-priced. GRID's CS2 page names IEM events (in November), ESL Pro League,
BLAST Premier and CCT among its relationships ([CS2](https://grid.gg/data/games/counter-strike-2/)); that is not Open
Access coverage.

**For the data job:** under the 2022 terms, showing GRID data on a public website reads as disclosing confidential
data, and an ad-supported site could pass the revenue cap. Even a granted key would need GRID to confirm in writing
that a public site may show the data, and with what credit. Only the owner can ask; a worker never signs up or writes
to GRID.

## HLTV: ruled out

The [HLTV terms](http://web.archive.org/web/20260722005435/https://www.hltv.org/terms) (*"Effective 27th. January
2025"*, Wayback copy) forbid (2.2) *"data mining or web scraping in relation to the Website and/or any of the
content"* and building *"a similar or competitive website, product, or service"*; the November report adds that they
forbid commercial exploitation and allow personal use only. No official API or data licence was found. The clause
reads as covering automated downloads of the demo files HLTV hosts too.

## Steam Web API: not a source

- [`GetSupportedAPIList`](https://api.steampowered.com/ISteamWebAPIUtil/GetSupportedAPIList/v1/) without a key lists
  one CS interface, `IGCVersion_730` (the game coordinator's version).
- The keyed CS interfaces appear only in the unofficial [xPaw documentation](https://steamapi.xpaw.me/): Major Pick'Em
  and fantasy lineups (`ICSGOTournaments_730`), server status and leaderboards, player profiles and match sharing codes
  (a user's own matchmaking games only), items, and `ICSGOStreamSystem_730`, whose `GetMatchScoreboard` is
  undocumented, has no known parameters and needs a key.
- Valve's [Web API docs](https://partner.steamgames.com/doc/webapi) document none of them, and none is documented to
  give pro-match results. **Check before relying on it.**

Valve's Regional Standings, which the recaps use, are a GitHub repository, not the Steam Web API
(`docs/feasibility/vrs-recaps.md`).

## Live commentary: Game State Integration and Playcast

Tried in Project Wingman 2026-09: Valve's Game State Integration makes a CS2 client post its game state to a local HTTP
endpoint ([Valve's GSI page](http://web.archive.org/web/20260822132749/https://developer.valvesoftware.com/wiki/Counter-Strike:_Global_Offensive_Game_State_Integration),
titled for CS:GO, *"last edited on 14 July 2026"*; CS2 has it, per its
[release notes](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=730&count=300&maxlength=0) of
2023-10-17). An owner test on 2026-09-28 got complete all-player data while spectating a local bot match. Live
tournament data would come only from watching a match's CSTV Playcast inside the client: an unverified route, since
no test reached one. Parsing Playcast or demo files outside the client has no found authorization. It needs a CS2
client, so it is not usable server-side.

## Options for pcesports

1. **Stay on PandaScore's free plan (recommended).** Effort: none. Adds nothing; keeps the terms risk the owner
   accepted. It already gives what the Watch page and recaps use.
2. **Ask GRID about Open Access, as a second source next to PandaScore.** Effort: one email by the owner (is Open
   Access open, live or historical, which CS2 tournaments, do the 2022 terms apply, may a public ad-supported site show
   the data and with what credit). If GRID says yes on every point: a second client in the `matches` domain, a key in
   the data job's env file and a credit in `DATA_CREDITS`: a few days of work (a guess). Adds: a cross-check of
   PandaScore's results and tiers, and per-map scores (in the schema, never seen). Likely blocked by the
   confidentiality clause and the revenue cap.
3. **Pay for post-match detail** (map names, per-map scores) if the site needs it. Effort: an owner money decision,
   then a new or changed client in the `matches` domain. Liquipedia's data API has both, was $49 per month per data
   type in June 2026 (**check before relying on it**), and is the fallback the November report names, with a clear
   licence (CC-BY-SA, credit Liquipedia). PandaScore Historical starts at €400 per month; whether it has map names
   wasn't checked.
