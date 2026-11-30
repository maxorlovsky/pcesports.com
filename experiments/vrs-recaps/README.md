# Event VRS recaps: snapshot comparison experiment

Throwaway code behind `docs/feasibility/vrs-recaps.md`. Plain Node 24 with no dependencies, and no network: it reads a
local clone of Valve's repository. It doesn't touch the site's `package.json`.

`compare.mjs` compares an event's participants between two of Valve's global standings files:

1. It reads both standings files and every roster's details page at the newest commit that touched them, and names
   that commit, the release commit and any change in between (Valve replaced its 2026-09-07 release about 20 hours
   after publishing it). It also says whether the files credit HLTV.org.
2. Each snapshot's data cutoff is the newest match date on any of its details pages; a release with matches after its
   own date fails a check (the withdrawn September version did). Valve's dates are Pacific (America/Los_Angeles)
   dates, so the event file's dates are too.
3. Each participant (the event file's `vrs` name) is found in the **later** snapshot: the row with that exact name whose
   details page has a match against another participant inside the event's dates. Exact names matter: "FURIA" and
   "FURIA fe" are different rosters.
4. Its row in the **earlier** snapshot is the one sharing at least 3 players, Valve's own rule for "the same team"
   (`TEAM_OVERLAP_TO_SHARE_ROSTER` in Valve's `model/team.js`), whatever its name. The most shared players wins; a tie
   is reported as ambiguous and not matched. A different name is reported as a rename, fewer than 5 shared players as a
   roster change (who left, who joined), and an earlier row that two later rows continue as a split.
5. It checks that the event is inside the window (the earlier data ends before the event starts, the later data covers
   its last day and holds a match on it) and that each paid roster's prize dated inside the event's dates equals the
   organiser's figure. Valve dates a prize on the last day of the stage that paid it, so a Major's Stage 2 prizes carry
   Stage 2's end date. An unpaid roster can't be checked this way, and Valve lists only a roster's top ten prizes.
6. For every participant it counts the matches inside the event's dates against other participants ("event matches")
   and every other match and prize inside the window ("other matches in the window").

`--all` adds a pass over every roster of the later snapshot: how many were renamed, changed players, split, are new,
or match several earlier rows, which names several rows share, and how much the points moved for rosters that played
no match at all in the window.

## Run it

```sh
VRS=$(mktemp -d)/vrs
git clone https://github.com/ValveSoftware/counter-strike_regional_standings "$VRS"
node compare.mjs --repo "$VRS" --all          # the Cologne Major, cologne-2026.json
node compare.mjs --repo "$VRS" --event <file>  # another event, in the same shape
```

The output is Markdown, printed to stdout; nothing is written. The report's figures come from this run (2026-11-30, with
Valve's repository at `f8c55f25`, its 2026-11-02 release). The two releases it compares, files and roster pages, are
unchanged since their release commits, `510968f5` (2026-06-01) and `050a38d7` (2026-07-06), so a later clone gives the
same result unless Valve rewrites them, which the output would show.

## The event file

`cologne-2026.json`: the event's dates (Pacific, as Valve's files; for Cologne the same as UTC), where its participants
come from, the two standings files, and per participant the organiser's name (`esl`), PandaScore's (`pandascore`), the
VRS name (`vrs`) and the organiser's prize (`prize`, US dollars). The participants and prizes are ESL's event page; PandaScore's Cologne Major 2026 serie lists the same 32
teams, and its stages give the dates (Stage 1 from 2026-06-02, the grand final on 2026-06-21). The `vrs` names were
matched by hand: organisers, PandaScore and Valve name teams differently ("Team Falcons", "Falcons"; "TheMongolz",
"The MongolZ").
