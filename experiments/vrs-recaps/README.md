# Event VRS recaps: snapshot comparison experiment

Throwaway code behind `docs/feasibility/vrs-recaps.md`. Plain Node 24 with no dependencies, and no network: it reads a
local clone of Valve's repository. It doesn't touch the site's `package.json`.

`compare.mjs` compares an event's participants between two of Valve's global standings files. Valve's model leaves out
every match of an event not finished at release time (`filterInProgressEvents` in Valve's `model/data_loader.js`) and
adds it in a later release, so what two releases differ by is compared as sets of matches, roster by roster, never as
a date range.

1. It reads both standings files and every roster's details page at the newest commit that touched them, and names
   that commit, the release commit and any change in between (Valve replaced its 2026-09-07 release about 20 hours
   after publishing it). It also says whether the files credit HLTV.org.
2. A release whose newest match (on any details page) is after its own date fails a check (the withdrawn September
   version did). Valve's dates are Pacific (America/Los_Angeles) dates, so the event file's dates are too.
3. Each participant (the event file's `vrs` name) is found in the **later** snapshot: the row with that name (ignoring
   case) whose details page has a match against another participant inside the event's dates. Similar names don't
   match: "FURIA" and "FURIA fe" are different rosters.
4. Its row in the **earlier** snapshot is the one sharing at least 3 players, Valve's own rule for "the same team"
   (`TEAM_OVERLAP_TO_SHARE_ROSTER` in Valve's `model/team.js`), whatever its name. Valve compares player ids; the files
   only show nicknames, so this compares nicknames, ignoring case. The most shared players wins; a tie is reported as
   ambiguous and not matched. A different name is reported as a rename, fewer than 5 shared players as a roster change
   (who left, who joined), and an earlier row that two later rows continue as a split: nothing is compared with a split
   row, and the participant shows its later rank and points only.
5. It checks that at most one release lies between the two and that they are at most 10 weeks apart, that the
   earlier one holds none of the event's matches, that the later one adds a participant's match on the event's last
   day, and, with a `next` release, that none of the event's matches waits for that one. It also checks that each paid
   roster's prize the later release adds inside the event's dates equals the organiser's figure. Valve dates a prize
   on the last day of the event it came from, as HLTV divides events: Cologne's Stage 2 prizes carry 9 June, Stage 3's
   the final's 21 June. An unpaid roster can't be checked this way, and Valve lists only a roster's top ten prizes.
6. For every participant it lists what the later release adds to its earlier list: the matches inside the event's
   dates against other participants ("event matches"), and every other match and prize ("other matches added"). A
   match is the same in both releases by its date, opponent and result, or by date and result alone, because Valve
   shows an opponent under its latest name. With a `next` release it also lists the matches dated up to the later
   release that only the next one holds ("held back": events still running at release).

`--all` adds a pass over every roster of the later snapshot: how many were renamed, changed players, split, are new,
or match several earlier rows, which names several rows share, how many matches came a release late, and how much the
points moved for rosters the later release adds no match to.

`events.mjs` checks the report's release-pair rules on a whole year: PandaScore's tier `s` and `a` events (one per
serie), and for each the first release that holds a match of its last day and the last release before it that holds
none of its matches (a participant against a participant, inside the event's Pacific dates). It counts the events
each rule keeps, against a rule on dates (the releases' newest matches around the event's dates). Team names are
matched loosely (case, punctuation and spaces, a leading "Team", a trailing "Esports", "Gaming", "Team" or "Club"), and
the output says how many of each event's teams the pair's two releases hold.

## Run it

```sh
VRS=$(mktemp -d)/vrs
git clone https://github.com/ValveSoftware/counter-strike_regional_standings "$VRS"
node compare.mjs --repo "$VRS" --all          # the Cologne Major, cologne-2026.json
node compare.mjs --repo "$VRS" --event <file>  # another event, in the same shape
PANDASCORE_TOKEN=... node events.mjs --repo "$VRS" --year 2026
```

Both print Markdown to stdout. `compare.mjs` writes nothing and makes no network call. `events.mjs` reads PandaScore
(1 request per 100 tournaments, 1 for 2026) and keeps the responses in `cache/` (git-ignored); delete it for fresh
data. The report's figures come from these runs on 2026-11-30, with Valve's repository at `f8c55f25` (its 2026-11-02
release). The two releases it compares, files and roster pages, are unchanged since their release commits,
`510968f5` (2026-06-01) and `050a38d7` (2026-07-06), as is the next one, `467b9d2e` (2026-08-03), so a later clone
gives the same result unless Valve rewrites them, which the output would show.

## The event file

`cologne-2026.json`: the event's dates (Pacific, as Valve's files; for Cologne the same as UTC), where its participants
come from, the two standings files, and per participant the organiser's name (`esl`), PandaScore's (`pandascore`), the
VRS name (`vrs`) and the organiser's prize (`prize`, US dollars). `snapshots.next` (optional) is the release after the
later one. The participants and prizes are ESL's event page; PandaScore's Cologne Major 2026 serie lists the same 32
teams, and its stages give the dates (Stage 1 from 2026-06-02, the grand final on 2026-06-21). The `vrs` names were
matched by hand: organisers, PandaScore and Valve name teams differently ("Team Falcons", "Falcons"; "TheMongolz",
"The MongolZ").
