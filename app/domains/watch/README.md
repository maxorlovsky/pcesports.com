# watch

"What should I watch?": the after-match rating of each finished tier-1 CS2 match, the list the data job writes, and the
Watch page that shows it (at `/watch`, and at `/` under the same canonical address). Depends on `site` (the page's SEO),
`matches` (the matches and their results) and `vods` (each match's official VOD, and its official highlights).

- `index.ts` (plain TypeScript, shared by the app and the data job):
  - `toResult`, `mergeResults`, `replay`, `winChance`, `RESULTS_DAYS`: team strength, an Elo rating replayed over the
    last year of PandaScore's tier s and a results of every league (K 32, x1.25 for a best-of-five, x0.75 for a
    best-of-one; each team starts at 1500).
  - `rate`, `stagePoints`, `eventPoints`, `strengthPoints`, `closeness`, `labelOf`, `roundOf` and the thresholds: the
    rating.
  - `watchEntries`, `strengthScale`, `recentEntries`, `inList`, `SCALE_DAYS`: the list, in order; `LIST_DAYS` and
    `LABELS` (`page.ts`, which the page imports too).
  - `parseWatched`, `markWatched`, `watchedCount`, `WATCHED_LIMIT` (`watched.ts`): the visitor's watched replays, as
    the page keeps them in the browser (see "Watched replays").
  - `parseSaved`, `markSaved`, `savedOf`, `savedCards`, `SAVED_KEY`, `SAVED_LIMIT`, `SAVED_DAYS` (`saved.ts`):
    the visitor's saved replays (see "Saved replays").
  - `eventSections`, `dayRange` (`sections.ts`): the page's layout, one section per event; `crestOf`, `bannerOf`,
    `initialsOf`, `ART_REGISTRY`, `ART_DIR` (`art.ts`): the artwork it may show (see "Artwork").
  - the types `Result`, `BeforeMatch`, `ClosenessInput`, `Rated`, `StrengthScale`, `WatchEntry`,
    `WatchData`, `ShownEntry`, `CardEntry`, `SavedReplay`, `ReplayLinks`, `Label`.
- `server/index.ts`: `WATCH_DATA` names the file the job writes. The Watch and Saved views load the filesystem
  readers `shownEntries` and `replayLinks` inside `import.meta.server`.
- `views/WatchPage.vue` (`app/pages/watch/index.vue` and `app/pages/index.vue`): the list of the last `LIST_DAYS` (7)
  days, one section per event under its banner (`ui/EventBanner.vue`), the event of the list's first match first, and in
  each event its labels best first, each match in the list's order. A match is a head-to-head card (`ui/MatchCard.vue`):
  stage and date, its two teams, each behind its own tap (`ui/TeamSide.vue`, a `<details>`, no script), and "Watch VOD",
  filled on the list's first match (see "Two cuts"). "Hide teams" closes every revealed team at once; it needs the
  page's script, so it shows once that runs and a team is open, and the hint "Tap a crest to reveal one team" shows
  otherwise. Each card also has "Mark watched" and a Save toggle (a bookmark over the gap between its crests, above
  "vs"), and the shortlist's head a "Saved" link, the progress ("1 of 3 watched") and "Hide watched" (see "Watched
  replays" and "Saved replays"). With an empty list the page says so, links three starter guides by path (the `guides`
  domain sits above this one) and the Saved view. Below "How it works", it links to the guides (`/guides`).
- `views/SavedPage.vue` (`app/pages/watch/saved.vue`): the Saved view at `/watch/saved` (see "Saved replays").
- `data/watch.json`: the last `LIST_DAYS`' entries only, so a match ageing out is a change the job publishes and the
  site is rebuilt without it. Not in the code branches. The data job publishes it on the `data` branch, and
  `tools/data-job/pull.mjs` puts it here for a build (git ignores the folder). Shape:
  `{ source, entries: WatchEntry[] }`.
- The results the ratings are replayed from stay in the data job's state folder (`state.json`, `results`), never in
  the data branch.

## Two cuts

An entry has its full-match VOD (`videoId`) and, when the `vods` domain linked them, the organiser's official
highlights (`highlightId`); entries of older data have none.

- **Full match only:** "Watch VOD ↗" opens it directly, as a plain link.
- **Both:** "Watch VOD" with a downward chevron opens a menu of two links, "Official highlights ↗" then "Full match ↗",
  each opening that video directly. The menu is a `<details>` (a disclosure of links, not an ARIA menu), so it opens
  with a click, a tap, Enter or Space, and without the page's script too. The script adds the rest: Escape (wherever
  the focus is) closes it and puts the focus back on "Watch VOD", the arrow keys move between its links, a press or a
  focus outside it closes it, and so does picking a link, which also puts the focus back on "Watch VOD": whatever hides
  the focused element moves the focus to one still shown. Each link's accessible name says which cut and which match,
  never a team.
- **In the Saved view only**, a match can have one cut left, or none: highlights alone are one direct link, "Official
  highlights ↗"; with neither the card says "Replay unavailable" (see "Saved replays").
- Nothing about the cuts goes on the card: no title, length, thumbnail or claim about either video, and highlights
  change neither the list nor its order. A highlight the job drops (deleted, private, 30 days unread) leaves the
  direct link.

## Watched replays

A visitor marks a replay watched on its card. The page keeps the marks in the browser's local storage
(`ui/useWatched.ts`; the key, `WATCHED_KEY`, in `watched.ts`): a JSON array of PandaScore match ids, the newest
`WATCHED_LIMIT` (200), so a replaced upload of the same match keeps its mark. Nothing leaves the browser.

- **Only with the script and storage.** The controls render after mount, and not at all where storage can't be read and
  written (blocked, no room): then there are no watched controls, and the rest of the page works as before. Corrupt or
  foreign storage reads as no marks, and the next mark writes a clean list. The progress line, the hint's row and the
  "Saved" link hold their place, and the Save toggle lies over the card's teams, so a first visit doesn't move the
  cards; a returning visitor's marks add "Hide watched" and "Hide teams" after mount, a row more at some widths (30 to
  52 px; with a Major week's list, at 320 to 350, 570 to 680 and 810 to 910 px wide).
- **Watched shows both teams.** "Mark watched" opens both sides of that card, and a card marked on an earlier visit
  opens both once the page has read the storage. Other cards keep their sides. "Undo" (the same button) removes the
  mark and puts the card's sides back as they were when this visit marked it; for a mark from an earlier visit, both
  close. Opening the VOD marks nothing.
- **Progress counts the shortlist**, every listed match of every event, whatever "Hide watched" shows; a mark for a
  match no longer listed doesn't count. Its bar has a segment per match up to `PROGRESS_STEPS` (12), and above that
  fills one track.
- **"Hide watched"** (a toggle, for this visit only, shown once a listed match is marked) hides the watched cards, a
  label with none left and, in an event with none left, says so. When the visitor marks a card while it is on, the
  focus moves to the next card still shown, or the one before, or else to the toggle.

## Saved replays

A visitor saves a replay with the bookmark on its card, and finds it at `/watch/saved`, linked from the shortlist's
head (and from the page's empty state), after it has left the shortlist too. The page keeps the list in the browser's
local storage (`ui/useSaved.ts`; the key, `SAVED_KEY`, in `saved.ts`): a JSON array of PandaScore match ids, each with
what its card showed (event, stage, day, teams), the newest `SAVED_LIMIT` (100): a 101st save drops the oldest. Never
a YouTube id, and nothing leaves the browser. Saving marks nothing watched and opens no team.

- **Only with the script and storage**, as watched replays: the toggle renders after mount, and not at all where
  storage can't be read and written; corrupt or foreign storage reads as nothing saved, and a record this page didn't
  write is left out. The Saved view then says why it is empty. With JavaScript off it says it needs it.
- **What plays comes from the build only.** The Saved view's payload holds the current links of `vods.json` (full
  matches and highlights, nothing else of a match) of the matches that began in the last `SAVED_DAYS` (the matches
  data's `KEEP_DAYS`, 30) before the build (`replayLinks`); the browser picks the saved ones. So a saved match plays for
  as long as the `vods` domain keeps its link, by that domain's rules ("Stored links", "YouTube's 30-day rule"):
  refreshed every 7 days, dropped when deleted, private, moved to another channel, its channel taken off the whitelist
  (`channels.json`), or 30 days unread. A channel the daily whitelist check stops keeps its stored links, here as on the
  shortlist. Every link it ships was read from YouTube after its match began, inside YouTube's 30 days even when the
  build's data is old. A card with both cuts gets the "Watch VOD" menu, with the full match only the direct link, with
  highlights only "Official highlights ↗" (see "Two cuts"), and with neither "Replay unavailable": the card stays, with
  its teams on tap and "Mark watched", until the visitor removes it.
- **The same rules as the shortlist.** Each card is `ui/MatchCard.vue` with its event named above its stage: the
  teams one tap at a time, "Mark watched" opening both (the marks are the same storage), "Hide teams" or the hint.
  The order is the visitor's: newest saved first, which says nothing of a result. Removing a card moves the focus to
  the next card's toggle, or the one before, or the page's title.
- **Not for search engines:** the page is noindex, has no canonical URL and is not in the sitemap; `check:build` checks
  that, the reveal rules on its HTML, and no result of any match whose links it carries.

## The rating

**rating = stakes + closeness**, measured on 621 tier-1 matches (2026-03-01 to 2026-11-08) before it was built.

- **Stakes** (known before the match), added up:
  - the stage (`stagePoints`): a grand final 3; a semi-final or a playoff upper or lower final 2; another playoff match
    1, a third-place one 0.5; a group match whose round's name says it may eliminate or advance a team (an
    elimination match, a decider, a winners' match, an upper bracket final, any lower bracket match), or a Swiss round
    with a team on two wins or two losses, 1; any other group match 0;
  - the event (`eventPoints`): a Major 1, PandaScore tier s 0.5, tier a 0;
  - the teams' strength (`strengthPoints`): both teams' average rating before the match, scaled from -0.5 to 1
    between the median and the 90th percentile of the last `SCALE_DAYS` (250) of results.
- **Closeness** (after the match, `closeness`), the strongest of: an upset (the winner had under 35% chance before
  the match) 1; a map of 60 minutes or more 1 (every such measured map went to overtime); a map of 50 to 60 minutes
  0.5. It reads only the maps every series of its length plays (maps 1-2 of a best-of-three, 1-3 of a best-of-five).
- **Labels:** Must watch at 3.5 or more, Worth a watch at 1.75 or more, For fans below.
- **Order:** by label, then by stakes, then newest first.

Invariants:

- **No result before the click.** A label must not let a visitor read off the winner, the score or the map count, so
  closeness never reads whether a series went the distance or came back from map 1 (in a best-of-three both are the
  map count), only the maps every series plays, and the strongest single signal, so a label never says "it was an
  upset". Matches that share a label are ordered by stakes, known before the match, so a position says nothing more.
  A change to the rating measures the leak again: the share of best-of-three that went to three maps per label, against
  the base rate (40% when measured; per label 52%, 43% and 39%), and the same for the favourite winning.
- **Nothing in the build reveals a result.** `data/watch.json` holds what the page shows and nothing else (no score,
  winner, map count, rating or stakes). The page reads it on the server at build time (`useAsyncData` with
  `import.meta.server`), so its HTML and payload get only the shown entries. `npm run check:build` fails if a listed
  match's result fields or its winner's id or map lengths are in the build's data (JSON, inline scripts, value
  attributes), or its score, map count or winner is written out in the usual ways in a page, its data, its styles or
  a script's strings (`tools/check-build.mjs` names what it can't read).
- **Teams on tap, one at a time.** Later rounds name who won earlier ones, so every entry hides its teams until the
  visitor taps, and each tap reveals one team: its name and crest, nothing of the other side. The one exception is a
  match the visitor marked watched: "Mark watched" opens both its sides, and so does the mark on a later visit, once the
  page has read it (see "Watched replays"). Closed, a side shows "?" and "Team hidden" and its accessible name says
  which side it is, never which team. `npm run check:build` fails if the Watch page names a listed team, or shows its
  crest (any reference to its file, however written, in the page or a stylesheet), anywhere but inside that team's own
  closed side, or a side is open before the click (`revealProblems`). Anything new a side shows of its team (a crest, a
  colour, a flag) joins that check in the same change.
- **The page's order says no more than the list's.** Events come in the order of their best match in the list, and
  inside an event the list's own order holds (label, then stakes, then newest).
- **Closeness has one entry point.** Everything it reads comes in through `ClosenessInput`: a paid source's per-map
  round scores would be one more field of its `maps`, and no other code changes.
- The results come from PandaScore only, and no YouTube data goes into the rating ("Source: PandaScore", the footer's
  `DATA_CREDITS`).

Four guides describe this page, and so do its own "How it works" promises: `watch-cs2-without-spoilers.md` (the card,
the reveal, watched replays), `how-the-watch-rating-works.md` (the order, hidden teams), `cs2-formats-explained.md` (the
stage line, hidden teams) and `where-to-watch-official-cs2-vods.md` (the card and its link). A change to the page's
order, cards or reveal rewrites every one of their lines it makes untrue (search them all for the claim), saying exactly
what the code does (the order is label, then stakes, not the rating). Look at a change with the live list (the `data`
branch's files; about 60 matches on a Major week), with test highlights when it has none, and measure a card change
against the base, before and after mount, with every stage name `matches.json` holds, at 320 to 1920 px.

## Artwork

`art.json` lists the artwork the page may show: each team crest and event banner with every name the list may give it
(matched whatever their case), its file (under `public/art/`), its `source` (an https URL), its `permission` (who
allowed this use, and when) and, for a crest drawn dark, `light` (a light tile). `tests/watch.test.mjs` fails on an
entry without them, a name two entries share, a missing file, a file over 150 KB, or an SVG with anything but plain
shapes, groups and gradients (no script, link, handler, escape, doctype or stylesheet, and no attribute value, a
namespace aside, that could name an address), so no listed crest shows broken. A crest is `loading="lazy"` in a closed
side: Chromium fetches it when the side opens, or at once with JavaScript off (lazy loading needs scripting).

- **Team crests:** the teams' public icons as Counter-Strike 2 ships them, from
  <https://github.com/Juknum/counter-strike-icons> (`cs2/panorama/images/tournaments/teams/`, Valve's short code as the
  file name), shown to identify the team, by the site owner's ruling of 29 November 2026. Files exported with a doctype
  had it removed, its entities written out. A team the file doesn't list (a new team, a name the data spells another
  way) gets a plain crest with its initials (`initialsOf`): add its name to its entry, or its icon and an entry. No
  player photos.
- **Event banners:** none listed; every event gets the page's own art (an original shield and crosshair,
  `ui/EventBanner.vue`). An organiser's event art needs the organiser's permission.
- **The game:** "CS2" as text in the header, not Valve's Counter-Strike 2 logo.
