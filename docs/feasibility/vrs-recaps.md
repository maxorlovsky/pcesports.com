# Feasibility: Valve Regional Standings (VRS) movement in event recaps

Research date: 2026-11-30. Experiment code: [`experiments/vrs-recaps/`](../../experiments/vrs-recaps/README.md).

**Question.** After a finished event, can an ad-supported PCesports recap show a short list of notable participating
rosters with their global VRS rank and point movement, taken from Valve's published standings? What data is there, how
often, may the site reuse it, and how is a roster followed from one snapshot to the next?

**Short answer: the data works, but the right to republish it is unresolved. No-go for Valve's ranks and points on the
site for now; go for a link-only recap, which likely needs no permission.**

- **Data: yes.**
  - Valve publishes the global and three regional standings once a month (on the first Monday since December 2024),
    as Markdown files in a public GitHub repository, with a details page per roster that lists every ranked match of
    its past six months (dated) [V2, V3, V4].
  - The Cologne Major's 32 participants are all in both the 1 June and 6 July files, matched with Valve's own "3 shared
    players" rule.
  - The comparison reproduces the prototype's five rows exactly (section 3).
- **Rights: unresolved.**
  - The repository has no license and no reuse terms [R1, V2].
  - My reading of GitHub's terms: they let other users view and fork a public repository on GitHub, not republish it
    elsewhere [R2, R3].
  - Valve's files credit HLTV.org for the event data [V1], and HLTV forbids commercial use of its content [H1].
  - Someone else asked Valve for a license on the repository's issue tracker on 2026-10-22, and it is still unanswered
    [R4]. Valve has commented once on that tracker, to say it isn't the place for general feedback [R5].
- **Attribution: snapshot movement only, never the event.**
  - Valve counts an event's matches only once the event has finished [V3]. So the difference between two releases is
    every event Valve added in between (four or five weeks), plus the ageing of older results. It isn't a date range:
    10 Cologne participants' matches of 1 to 5 July are missing from the 6 July release and first appear on 3 August.
  - Between the 1 June and 6 July releases, 167 of the 168 matched rosters that gained no match at all still moved, by
    a median of 40 points.
  - A recap must name the two releases, not credit the event (section 4).
- **Fallback: link-only.** The recap names the event's last-stage teams (PandaScore's data, already credited on the
  site), in alphabetical order of PandaScore's names, and links each one to its own page in Valve's two dated
  releases. Valve's ranks neither choose nor order them, and the site shows no rank or point from Valve. Section 5 has
  the rules, and section 6 the owner's choices.

## 1. What Valve publishes

Repository: <https://github.com/ValveSoftware/counter-strike_regional_standings>, read through a clone at `f8c55f25`
(the 2026-11-02 release).

| Question | Finding | Evidence |
|---|---|---|
| **Format** | Markdown only. One standings file per list and release (`standings_global_2026_07_06.md`, and `_europe_`, `_americas_`, `_asia_`), and one details page per ranked roster in `details/<date>/`. No JSON or other machine-readable output: a request for it has been open, unanswered, since 2024-06-20 [V5]. A one-year match sample (`data/matchdata_sample_20230829.json`) is never updated | The repository's tree |
| **Two folders** | `invitation/` holds one release a month since 2024-08-06, and Valve's tournament rules name it as the only version that counts for invites [V4]. `live/` held more: about weekly from 2024-08-06 to 2025-01-27 (19 releases in 2024, 18 in 2025, against 5 and 12 in `invitation/`), and an extra one on 2025-02-24. In 2026 both hold the same 11 releases, and the 1 June, 6 July and 3 August releases (files and roster pages) are byte-identical in both | `ls` and `diff -r` of the two folders; [V4] |
| **Cadence** | Monthly in `invitation/` (the row above for `live/`'s weekly period), on the first Monday since 2024-12-02; the 2024 releases before it fell on a Tuesday or a Wednesday. All 11 releases of 2026 are dated on a Monday from 01-05 to 11-02 [V3, V4]. One release came late and changed: the 2026-09-07 files were committed on 2026-09-08 and replaced about 20 hours later, on 2026-09-09 (745 changed lines in the global file). The withdrawn version held matches of 2026-09-08, after its own date; the replacement ends on 2026-09-06. It is the only 2026 release changed after its release commit (all four lists, in both folders). The repository's own readme only says "periodically" [V2] | `git log` per file |
| **Data cutoff** | The newest match in a release is usually the day before its date: 2026-05-31 for the 1 June release, 2026-07-05 for the 6 July release. The 2026-01-05 release holds matches of 2026-01-05 itself, and the withdrawn September version included events not yet finished [V6]. The newest date is not a cutoff for everything, though (next row) | `compare.mjs` |
| **Unfinished events** | Valve's model drops every match of an event not finished at release time (`filterInProgressEvents`), and adds them in a later release. 9z's five matches of 1 to 5 July are missing from the 6 July release and in the 3 August one. Of the matches the 6 July release adds to rosters that kept their name and five players (and share it with no other row), 36 matches dated 23 to 31 May are missing from the 1 June release, and 34 dated 27 June to 5 July are missing from the 6 July release and first appear on 3 August (each match counted once). So a release covers the events finished by its date, not every match up to its newest date | [V3] (`filterInProgressEvents`); `compare.mjs --all` |
| **Time zone** | Valve writes match and prize dates as Pacific dates (America/Los_Angeles). PandaScore's times are UTC, so an Asian event's early matches fall on the day before in Valve's files: PGL Major Singapore's Stage 1 starts at 2026-11-24T04:00Z, which is 23 November in Pacific time. Cologne's dates are the same in both | [V3]; `model/main.js` (`timeZone: 'America/Los_Angeles'`) |
| **Standings fields** | Rank ("Standing"), points (whole numbers), the team name, the roster (player nicknames) and a link to the details page. No team or player ids, no logos, no country, no change from the last release | `standings_global_2026_07_06.md` |
| **Details fields** | Team name, roster, global and regional rank, region, the points with one decimal ("Final Rank Value") and how they were built (four factors and head-to-head adjustments). A table of every match counted: a match number (Valve's per release, not a stable id: Gaimin Gladiators' 22 May match against Inner Circle is 336 on 1 June and 997 on 6 July, so the comparison matches games by date, opponent and result), date, opponent's name, W/L, weights, the factor values, the head-to-head adjustment and the five players who played it. A table of the roster's top ten prizes of the past six months: the date of the event's last match (as HLTV divides events: at Cologne, Stage 2's prizes carry 9 June, Stage 3's and the playoffs' the final's 21 June) and the amount. **No event names, scores, maps or stages** | `details/2026_07_06/0005--furia--fallen-kscerato-molodoy-yekindar-yuurih.md` |
| **Roster shown** | Valve's "active roster": the most recent players with at least 5 of the roster's last 10 matches. It can lag: Gaimin Gladiators played with fer from 2026-05-22, but the 1 June file still lists felps | Valve's `model/team.js` (`setActiveRoster`); the two Gaimin Gladiators pages |
| **Same team over time** | Valve's model treats a lineup as the same team if it keeps 3 players (`TEAM_OVERLAP_TO_SHARE_ROSTER = 3`), by player id, and gives it its latest name. A lineup with three or more new players is a new roster. The files show nicknames only, so the comparison matches nicknames (ignoring case); a player who changes nickname between releases lowers the count, which fails safe (no movement shown) | `model/team.js`, `model/data_loader.js` (`insertTeam`) |
| **Attribution** | The last line of every standings and details file: "Event data for Regional Standings provided by HLTV.org" [V1] | Every file read |

## 2. Rights: attribution and commercial reuse

| Question | Finding | Evidence |
|---|---|---|
| License | None. GitHub's API reports `license: null` for the standings repository and for Valve's rules repository, and neither has a license file | [R1] |
| What no license means | GitHub's own help: without a license "no one may reproduce, distribute, or create derivative works from your work". Its terms give other users the right to use and reproduce a public repository "through the Service as permitted by GitHub's functionality". My reading: that is viewing and forking on GitHub, not republishing on another site | [R2, R3] |
| Terms in the repository | None about reuse. The readme invites people to "tinker and make something new", about the model and to propose a better one, not about republishing the standings | [V2] |
| The underlying data | Valve credits HLTV.org for the event data [V1]. HLTV's terms forbid commercial use of its content and building a similar website [H1]. I can't tell you for sure whether Valve's computed standings count as HLTV's content for a third party; I found no public statement of Valve's arrangement with HLTV | [V1, H1] |
| Asking Valve | A developer asked on 2026-10-22 for "the applicable license and attribution requirements" before showing the standings in a free desktop app. On 2026-11-30 the issue is open with no reply. In 40 comments on the repository's issues, Valve's one reply (2025-07-15) says the tracker "isn't a good fit" for general feedback. I found no other licensing contact for this data | [R4, R5] |
| Facts versus copies | My reading, not verified: a rank or a point total is a fact, and reporting a few facts in the site's own words is a different act from copying Valve's table or mirroring its files, which would be reproduction. Where the line sits for a database (the EU has a database right) is a legal question; this is not legal advice | - |

**Verdict: unresolved.** Nothing grants reuse, nothing forbids linking. So:

- **Link-only: go.** A plain link to Valve's public pages likely needs no permission (likely, not verified: that is the
  usual reading of linking, and this is not legal advice). The names and their order must come from the site's own
  data, not from Valve's ranks (section 5).
- **Valve's ranks and points on the site: no-go** until Valve answers or the owner accepts the risk (section 6).
- **A mirror or an automatic table of Valve's numbers: no-go.**

## 3. The Cologne comparison

**Inputs.**

- Event: IEM Cologne Major 2026, 2026-06-02 to 2026-06-21 (the same dates in UTC and Pacific time).
- Participants: ESL's event page lists 32 teams with their placings and prize money [E1]. PandaScore's "Cologne Major
  2026" serie (Stage 1, Stage 2, Stage 3, Playoffs) has the same 32 teams and the same dates, from Stage 1's start on
  2026-06-02 to the grand final on 2026-06-21.
- Snapshots: Valve's 1 June and 6 July global files in `invitation/` and their roster pages, both unchanged since
  their release commits, `510968f5` and `050a38d7`. The 3 August release (`467b9d2e`) shows what the 6 July one held
  back.
- Run: `node experiments/vrs-recaps/compare.mjs --repo <clone> --all`.

**Checks (all pass).**

- The releases are consecutive, 35 days apart, and neither holds matches after its own date.
- The 1 June release holds none of the event's matches; the 6 July release adds them, the grand final of 2026-06-21
  included, and the 3 August release adds none.
- All 32 participants were found in the 6 July file, with matches against other participants inside the event's dates.
  Each one's 1 June row was found by 3 or more shared players.
- **Coverage:** for all 24 participants that ESL paid, the prize the 6 July release adds inside the event's dates
  equals ESL's figure. That ties their details to this event, although Valve's files never name it. The 8 unpaid teams
  are tied to it by their matches only. Valve lists only a roster's top ten prizes, so a small prize can be missing;
  this check is for the research, not for production.

**The prototype's rows.** The screenshot's five rows are exactly the files' figures:

| Team | Global rank | Points | Change |
|---|---|---|---|
| FURIA | #11 -> #5 | 1716 -> 1797 | +81 |
| Falcons | #3 -> #2 | 1954 -> 1988 | +34 |
| Spirit | #2 -> #1 | 1990 -> 1993 | +3 |
| Natus Vincere | #4 -> #4 | 1940 -> 1837 | -103 |
| Vitality | #1 -> #3 | 2024 -> 1908 | -116 |

With section 5's cutoff for figures (top 8 of either release), the recap would also list MOUZ, Legacy, Aurora and The
MongolZ: nine rows. The link-only cutoff (the last stage's teams) gives the eight playoff teams, by PandaScore's
names: 9z, Aurora Gaming, BetBoom Team, FURIA, G2, Spirit, Team Falcons and Vitality. The script prints all 32.

**The edge cases, and what the comparison does with them.**

| Case | Seen in this window | Handling |
|---|---|---|
| **Changed roster** | BetBoom kept 4 players: S1ren on 1 June, d1Ledez in every one of its 13 event matches. Gaimin Gladiators: felps on 1 June, fer since 2026-05-22 (the lag above) | Same team when 3 or more players are shared (Valve's rule). The row is kept, with a note of who left and who joined |
| **Renamed roster** | No Cologne participant. Across all 378 rosters of 6 July, 9 kept 3 or more players under a new name (e.g. "Tricked" -> "Echo", "mouse" -> "Villainous") | The earlier row is found by players, never by name, and the row notes the old name |
| **Split roster** | No Cologne participant. 5 rows of 1 June continue as two rows each on 6 July (10 rows), e.g. "brazylijski luz" (4 players) and "Mai Tai" (3 players of the same five) | Flagged: the earlier row belongs to no single later row, so nothing is compared with it. A participant whose earlier row is split shows its later rank and points only (the script's output for a probe with "Mai Tai": `#166`, `811`, no change) |
| **Same name, other roster** | Similar names: "FURIA" and "FURIA fe", "MOUZ" and "MOUZ NXT". Identical names: 33 names are held by two or more rows of 6 July, e.g. "ENCE" #152 and #169, "HOTU" #34 and #181 | The same name only (ignoring case), and the row must have played other participants inside the event's dates; two such rows means no match |
| **No earlier row** | No Cologne participant. 26 rosters of 6 July shared fewer than 3 players with every 1 June row (new or newly ranked), and 4 matched two 1 June rows equally | Not matched, so no movement. The team can still be named, as "new lineup" or "not ranked on <date>" |
| **Unrelated events in the window** | The 6 July release adds other events' matches for 2 participants: GamerLegion 2 (2026-06-23 and 24) with a $2,000 prize dated 2026-06-28, Sharks 5 (2026-06-23 to 28) with a $7,500 prize. 10 participants also played from 1 to 5 July (3 to 5 matches each: 9z, B8, BetBoom, BIG, Lynn Vision, MIBR, Monte, PARIVISION, SINNERS, TYLOO), and those count only from 3 August | Compared as sets: what the later release adds to each roster, never a date range. Counted, never subtracted: the label names the two releases, and a row can say "also played 2 other matches" |
| **Missing or late snapshot** | None missing in 2026 (one per month). The September release was a day late, held matches after its date, and was replaced about 20 hours later | A release with matches after its own date is rejected. The pair is the last release without the event's matches and the first with its final, at most one release between them and at most 10 weeks apart; anything longer means no automatic recap. A release changed after publication is read again (section 5) |

## 4. Snapshot movement is not event attribution

- **The window is wider than the event, and not a date range.** The 6 July release adds every event finished since
  1 June: the Major, other events' matches and prize money up to two weeks after its final, and late-May matches the
  1 June release held back. Events still running on 6 July wait for August.
- **Points move without any match.**
  - Valve scales every roster's points against the best and worst rosters, and weights results down with age over six
    months [V3].
  - So every roster moves when anyone plays, and when an old result fades.
  - Of the 168 rosters matched in both releases that the 6 July release adds no match to, 167 moved, by 1 to 347
    points (median 40).
- **The event's own share can't be separated** from two snapshots. The details pages give a head-to-head adjustment per
  match, but the starting value moves with every other roster's results. Splitting it would mean rerunning Valve's model
  on data the site doesn't have (HLTV's).

So the recap reports **movement between two dated releases**: "between Valve's 1 June and 6 July 2026 standings". It
never says "after Cologne" or "Cologne earned FURIA 81 points". Match-level attribution belongs to the watch list's
own data, not to the VRS.

## 5. Recommendation for production

**V1: link-only (no Valve figures on the site).** If the owner later gets Valve's permission or rules for figures, the
same rules apply and the rows add the rank and points.

**Eligibility.**

1. **Event:** a finished tier-1 event the site covers (PandaScore tier `s` or `a`, the watch domain's list), with its
   participants from PandaScore. Its dates are PandaScore's first match start and last match end, converted to Pacific
   dates as Valve writes them.
2. **Release pair**, by the event's matches, not by dates:
   - The later release is the first global release that holds an event match (participant against participant) dated
     on the event's last day.
   - The earlier release is the last one before it that holds none of the event's matches.
   - At most one release may lie between them. That keeps an event that runs across a release date with parts
     finished by then: Valve's events are HLTV's, and some stages are events of their own (Cologne's Stage 2 prizes
     carry Stage 2's last day, 9 June, while Stage 3 and the playoffs were one event). IEM Kraków 2026's Play-In (28
     to 30 January) is in the 2 February release, so its pair is 5 January -> 2 March (56 days). The PGL Major
     Singapore (Stage 1 from 23 November in Pacific time, playoffs 10 to 13 December) will likely have its first
     stages in the 7 December release, so its pair would be 2 November -> 4 January (63 days).
   - The two are at most 10 weeks apart. Two releases or more between them, or a longer gap (a skipped month on top of
     a straddling event), means no automatic recap.
   - A release whose newest match is after its own date is rejected (the withdrawn September version).
   - `events.mjs` checks the rules on PandaScore's 21 tier `s` and `a` events of 2026 that finished before the
     2 November release:
     - The pair by matches keeps all 21 with one release between, and 20 with consecutive releases only (not
       Kraków).
     - A pair by dates (the last release whose newest match is before the first day, the first whose newest match is
       on or after the last) also keeps all 21 with one release between, but with wider windows. ESL Pro League
       Season 23 gets 2 February -> 6 April (63 days, not 35), PGL Bucharest 2 March -> 4 May (63, not 28), XSE Pro
       League 1 June -> 3 August (63, not 28) and ESL Pro League Season 24 7 September -> 2 November (56, not 28):
       those events ran across a release date that held none of their matches. With consecutive releases only, the
       date rule keeps 16.
     - So the rule by matches gives the narrowest window that holds the whole event.
     - Its team matching is loose (case, punctuation and spaces, a leading "Team", a trailing "Esports", "Gaming",
       "Team" or "Club"). At the pair's two releases it found every team of 10 events, and at worst 14 of 16 (XSE Pro
       League's earlier release), 7 of 8 (Thunderpick) and 30 of 32 (BLAST Bounty Summer). An unfound team's early
       matches could hide in the earlier release.
3. **Settled release:** each file of the pair unchanged for 3 days, then read at its newest commit, which the recap
   records. The September release was replaced about 20 hours after it was first committed.
4. **Team:**
   - Its later row is found by its VRS name (ignoring case), and must have played another participant inside the
     event's dates.
   - Its earlier row is the one sharing 3 or more players, and no other later row may continue that same earlier row.
   - Several later rows of that name in the event's dates: no row is the team's, so it is listed by name only, with
     no link and no figure, until an alias settles which row it is.
   - No earlier row, two equally close earlier rows, or a split: the team is listed with its later row only. Link-only,
     it gets its later link and "no earlier row"; with figures, its later rank and points, without movement. Nothing
     is compared with a split earlier row, which belongs to no single later row.
   - The job reads, counts and links releases in `invitation/`: the folder Valve's rules name [V4], one release a
     month since August 2024. `live/` had weekly releases in late 2024 and January 2025, which would break "at most
     one release between". The experiment reads `invitation/` too; in 2026 the two folders are the same.
   - Valve's names differ from PandaScore's ("Team Falcons" and "Falcons"), so the names need an alias list, as the
     `vods` domain's `aliases.json` does for VOD titles.

**Notable cutoff.**

- **Link-only:** the teams of the event's last stage in PandaScore (Cologne: the 8 playoff teams), in alphabetical
  order of PandaScore's names. It uses the site's own data only, so Valve's ranks neither choose nor order the list. A
  last stage of more than 10 teams (Esports World Cup 2026's playoffs had 16) gets no automatic list, so no recap.
- **With figures, once cleared:** participants in the global top 8 of either release, at most 10 rows, ordered by the
  later rank. It's small, and keeps the teams that came into the event as favourites and the ones that rose. At
  Cologne it gives nine rows, the prototype's five included.

**Refresh.**

- **Daily check:** once a day, one of the data job's 15-minute runs reads Valve's repository (one request) and decides
  whether a new release has settled.
- **Recompute on change:** if a file of a shown recap changes after the commit it was read at, the job recomputes the
  recap and links the newer commit.
- **Lifetime:** each event's recap page stays, as a static page in the sitemap (opening closed, below); the Watch page
  links the newest one.
  A page is updated if Valve changes a file, and loses a link Valve removes. No YouTube data is involved, so the
  30-day rule doesn't apply.

**Where it lives, and spoilers.**

- **Its own page.** The Watch page can't carry it: `revealProblems` in `tools/check-build.mjs` fails the build when the
  page names a listed team anywhere but inside that team's own closed side, and the recap's teams often play in events
  still on the list. A recap page per event, linked from the Watch page by a link that names no team, keeps that
  invariant. Putting it on the Watch page needs an exception to it, which is the owner's call.
- **Behind a click, on the page too:** the recap reveals results, so it stays behind a click whose wording names no
  team and no figure. A page in the sitemap gets visitors who never clicked on the site (search results, shared links,
  link previews), so the recap page itself opens closed: its title, meta description and Open Graph tags name the
  event and the two releases only, and the team list and Valve's links (whose file names carry ranks) sit inside a
  closed disclosure. This follows AGENTS.md's spoiler rule (no "later round's teams" before the click): the
  last-stage list is exactly that. The build check runs `revealProblems` on the Watch pages only
  (`tools/check-build.mjs`), so the code that adds recap pages also extends the build check to them. Search engines
  may still index the text inside a closed disclosure and show it in a snippet (likely, not checked on this site);
  `data-nosnippet` on the disclosure is a further guard.
- **Other events' results:** the later release, its links and any movement also carry the results of every other
  event Valve counted in the window. So the closed summary says so ("results of every event Valve counted up to
  6 July 2026, not only the Cologne Major"), and the recap appears no sooner than `LIST_DAYS` (7) days after the later
  release, once its window's matches have left the Watch list. Saved replays keep VODs for 30 days (`SAVED_DAYS`), so
  the click and the summary, not timing, are what keep it spoiler-safe.
- **Ranks in Valve's links:** a details page's file name carries the rank (`0005--furia--…`), so even the link-only
  version reveals it on hover. Behind the click that is acceptable.

**Label and credit.**

- **Label (link-only):** "Cologne Major playoff teams in Valve's Regional Standings, before and after: the 1 June and
  6 July 2026 releases. Valve adds an event once it has finished, so any change between the two comes from every event
  added in that time, not only the Major, and from older results losing weight. Figures on Valve's GitHub."
  - It names the two releases, not a range of match dates: a release has no clean date cutoff.
  - With figures, the first sentence becomes "Global VRS change of Cologne Major teams between Valve's 1 June and
    6 July 2026 releases".
  - The prototype's "the updates reflect all ranking inputs during that window" is right, but too vague for a visitor.
- **Credit:** "Valve Regional Standings (event data: HLTV.org)" with a link to the repository. PandaScore's credit stays
  wherever its team names show.
- **Images:** no player photos. Team crests only by the `watch` domain's `art.json` rules.

**Manual or automatic.** A manual, link-only recap is the other way to do it.

- **Manual:** an editor reads the two releases for each event, picks the teams and writes the links by hand. It needs
  no code and no automated reading of Valve's unlicensed files, and it can cover what the rules skip (an Esports World
  Cup with 16 playoff teams, a longer gap between releases). It costs the owner's time on every event: PandaScore
  lists 21 tier `s` and `a` events of 2026 finished by early November, and product direction asks to keep manual
  upkeep low [D1]. I didn't time a manual recap.
- **Automatic:** the rules above, run by the data job. It reads Valve's files on the server (reading, not
  republishing) and publishes only PandaScore's team names and Valve's links.
- **Recommended: automatic link-only**, with a manual recap as the owner's option for an event the rules skip.

**If figures are cleared later.** The rows add "#11 -> #5, +81 points" in that exact form. The change is the difference
of the two whole-point figures in Valve's standings files, and it is the only figure the site computes: no decimals
from the details pages, no per-match or per-event split. The window label stays the same.

## 6. Decisions for the owner

1. **Valve's figures on the site.** Pick one; `link-only` is what this report recommends until Valve answers:
   - **`link-only`** (recommended): the site's own team list and links only, likely no permission needed.
   - **`own-words`**: a short recap in the site's own words quoting a few of Valve's ranks and points as facts, with
     the credit. This accepts a legal risk I can't size.
   - **`table`**: the prototype's table of Valve's ranks and points. This needs Valve's permission first.
2. **Asking Valve.** A public request (a GitHub issue, like [R4]) is public text in the site's name, so it's the owner's
   call. The precedent is five weeks without an answer, and I found no other licensing channel for this data.
3. **Defaults taken here** (each can be changed in this file before any code):
   - the link-only cutoff: the event's last-stage teams, alphabetical; no recap when that stage has more than 10
   - the cutoff with figures: the top 8 of either release, capped at 10 rows
   - automatic link-only recaps, manual only for an event the rules skip
   - the release pair chosen by the event's matches, with at most one release between and at most 10 weeks apart
   - a recap page of its own, in the sitemap, that opens closed (title and meta tags name no team), not the Watch
     page (which needs an exception to `revealProblems`)
   - releases read, counted and linked in `invitation/`, not `live/`
   - the 3-day settling wait
   - no recap until 7 days after the later release, and a closed summary that says it covers every event in the window

## Sources

Read on 2026-11-30 unless noted.

Valve
- [V1] "Event data for Regional Standings provided by HLTV.org": the last line of every standings and details file, e.g.
  [`invitation/2026/standings_global_2026_07_06.md`](https://github.com/ValveSoftware/counter-strike_regional_standings/blob/050a38d71d4f5f07d2618bb8bedd54268b93bddf/invitation/2026/standings_global_2026_07_06.md)
  (also [V1] in `cs2-data-and-vods.md`)
- [V2] The repository's [readme](https://github.com/ValveSoftware/counter-strike_regional_standings/blob/main/readme.md):
  "We will update the standings periodically up until the open qualifiers." and "After we ship the code and data in
  this repository, feel free to tinker and make something new. As long as your model does well and fits our goals,
  we’d be happy to consider it."
- [V3] The model, as of `f8c55f25`: [`model/team.js`](https://github.com/ValveSoftware/counter-strike_regional_standings/blob/f8c55f250fdef796d708aa32814587932154fa04/model/team.js)
  (`TEAM_OVERLAP_TO_SHARE_ROSTER = 3`, `setActiveRoster`),
  [`model/data_loader.js`](https://github.com/ValveSoftware/counter-strike_regional_standings/blob/f8c55f250fdef796d708aa32814587932154fa04/model/data_loader.js)
  (`insertTeam`, `filterInProgressEvents`, the six-month window),
  [`model/ranking_context.js`](https://github.com/ValveSoftware/counter-strike_regional_standings/blob/f8c55f250fdef796d708aa32814587932154fa04/model/ranking_context.js) (`getTimestampModifier`, the age weight),
  [`model/report.js`](https://github.com/ValveSoftware/counter-strike_regional_standings/blob/f8c55f250fdef796d708aa32814587932154fa04/model/report.js) (dates in `America/Los_Angeles`); the release commits, one per month in 2026
  ([`510968f5`](https://github.com/ValveSoftware/counter-strike_regional_standings/commit/510968f54723dcb698ad3b04d396140fc263c239)
  "Updating Regional Standings for 6/1/2026",
  [`050a38d7`](https://github.com/ValveSoftware/counter-strike_regional_standings/commit/050a38d71d4f5f07d2618bb8bedd54268b93bddf)
  "Updating Regional Standings for 7/6/2026"); the details pages of
  [1 June](https://github.com/ValveSoftware/counter-strike_regional_standings/tree/510968f54723dcb698ad3b04d396140fc263c239/invitation/2026/details/2026_06_01)
  and [6 July](https://github.com/ValveSoftware/counter-strike_regional_standings/tree/050a38d71d4f5f07d2618bb8bedd54268b93bddf/invitation/2026/details/2026_07_06)
- [V4] [Tournament Operation Requirements](https://github.com/ValveSoftware/counter-strike_rules_and_regs/blob/main/tournament-operation-requirements.md)
  (last changed 2025-12-08), 1.1: "the official system for ranking the performance of Rosters published by Valve, which
  is published monthly and shall be the basis for Direct VRS Invites. For avoidance of doubt, the only versions
  relevant to this document are provided in counter-strike_regional_standings/invitation"
- [V5] [Issue #1](https://github.com/ValveSoftware/counter-strike_regional_standings/issues/1), "Output data as JSON"
  (2024-06-20, open, no comments): "it would be useful to also generate `.json` files with the output contained in the
  `standings_*.md` and `details/*.md` files."
- [V6] [Issue #47](https://github.com/ValveSoftware/counter-strike_regional_standings/issues/47), "Unfinished events are
  included in the September 7th rankings" (2026-09-08, open)

Rights
- [R1] `gh api repos/ValveSoftware/counter-strike_regional_standings` and `.../counter-strike_rules_and_regs`: `"license":
  null`; no license file in either tree
- [R2] "without a license, the default copyright laws apply, meaning that you retain all rights to your source code and
  no one may reproduce, distribute, or create derivative works from your work."
  [GitHub Docs, "Licensing a repository"](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)
- [R3] "By making a repository public, you grant other Users a nonexclusive, worldwide license to use, display, perform
  and reproduce (by forking) Your Content through the Service as permitted by GitHub's functionality. You may grant
  additional rights by adopting a license."
  [GitHub Terms of Service](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service), D.5 (effective
  2026-04-27)
- [R4] [Issue #50](https://github.com/ValveSoftware/counter-strike_regional_standings/issues/50), "License request:
  displaying Regional Standings data in CSBOOST" (2026-10-22, open, no comments): "Could you please identify the
  applicable license and attribution requirements, and confirm whether this limited retrieval, local cache and display
  are permitted in a publicly distributed MIT-licensed desktop application?"
- [R5] Valve's only comment among the repository's 40 issue comments (`author_association` `MEMBER`), on
  [issue #32](https://github.com/ValveSoftware/counter-strike_regional_standings/issues/32#issuecomment-3076061383)
  (2025-07-15): "this feedback isn't a good fit for the purposes of a public issue tracker."
- [H1] HLTV's terms, as quoted in `cs2-data-and-vods.md` [H1-H4]: "You are not allowed to: commercially exploit the
  Website or any of its content in any manner;" and "construct and build a similar or competitive website, product, or
  service."

Product
- [D1] `docs/product-direction.md`: "Keep operating costs and manual upkeep low."

Event
- [E1] [ESL, IEM Cologne 2026](https://pro.eslgaming.com/tour/cs/cologne2026/): "32 Teams competed.", the "Placements"
  and "Prize Money" list (the 32 teams and their prizes are in `experiments/vrs-recaps/cologne-2026.json`)
- PandaScore (the site's match source, the owner's token): `/csgo/tournaments?filter[serie_id]=10488`, the "Cologne
  Major 2026" serie's four tournaments and their 32 teams
