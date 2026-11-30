# vods

The organisers' official full-match VODs and official highlights on YouTube: which channels count, reading their
uploads, linking each video to its match, and YouTube's 30-day rule. The data job (`tools/data-job/`) runs it. Depends
on `matches`.

- `index.ts` (plain TypeScript, for the data job and the `watch` domain):
  - `youtubeClient`: `channels.list`, `channelSections.list`, `playlistItems.list` and `videos.list`, 1 unit each,
    counted. `search.list` is never called.
  - `linkVods`, `candidates`, `missingVods`, `unmatchedUploads`: the full-match matcher and what the job's report lists;
    `linkHighlights`, `highlightCandidates`, `splitHighlightTitle`, `unmatchedHighlights`: the same for highlights.
  - `dueForRefresh`, `applyRefresh`, `pruneUploads`: the refresh and how long uploads are kept.
  - `CHANNELS_LIST`, `VOD_CHANNELS`, `HIGHLIGHT_CHANNELS`, `POLLED_CHANNELS` (both, the ones the job reads); the types
    `VodLink`, `HighlightLink`, `Upload`, `Channel`.
  - `VODS_DATA`: where `data/vods.json` sits, for the data job and the build (the `watch` domain's Saved view plays its
    current links).
- `channels.json`: the whitelist, with how each channel was verified (`docs/feasibility/cs2-data-and-vods.md`,
  section 2). `aliases.json`: team spellings organisers use that PandaScore's names miss, by PandaScore team slug.
- `data/vods.json`: not in the code branches. The data job publishes it on the `data` branch, and
  `tools/data-job/pull.mjs` puts it here for a build (git ignores the folder). Shape:
  `{ vods: VodLink[], highlights: HighlightLink[] }`; data from before highlights has no `highlights`, which reads as
  none.

Invariants:

- **Only whitelisted channels.** A channel joins `channels.json` only after the two-step check: the organiser's own
  site links the main channel, and the main channel's featured-channels section lists the VOD or highlights channel. Lookup by
  handle alone is not safe. The job re-checks daily that each channel it reads (`POLLED_CHANNELS`) is still featured by
  its parent and that its uploads playlist is the listed one, and stops reading a channel that fails, saying so (its
  stored links stay until it leaves `channels.json`).
- **Two kinds, kept apart.** A `vods` channel holds full matches, a `highlights` channel the organiser's official
  highlights; a full match is linked only from the first, highlights only from the second, and a title that says
  "highlights" is never a full match, however long (highlights run from minutes to over an hour).
- **The matcher:** a video from the organiser's VOD channel, published from the match's start until 72 h later and
  before the same two teams meet again (the rematch guard), titled `A vs B - <event words> ...` with both teams in
  either order, and 20 min to 6 h long (no clips, no broadcast days, no live stream). Only a played match (running or
  finished, no forfeit) gets one; any rematch not canceled or forfeited ends the window, even one not yet started (a
  missing VOD beats a wrong one). The earliest wins, one match per video. A run whose PandaScore read failed links
  nothing new.
- **Highlights** go through the same matcher with the organiser's highlights channel, a title
  `[<hook>!] A vs B - (Official) Highlights - <event words> ...` (the hook, "WINNER TO STAGE 2!", is dropped), and a
  length of 3 min to 6 h (no Shorts, no live stream). A missed highlight beats a wrong one, so a match with two
  candidates gets none (the report lists them), and so does a rematch while the same teams' meeting before it, within
  the publish window, has none linked: that meeting's highlights, up after the rematch began, would read as the
  rematch's. A match's highlights never change its full match, its place in the list or
  whether it is listed.
- **Stored links**, full matches and highlights alike, stay while their match is there and played and their channel
  listed for their kind, and, while the upload is kept, inside the match's window (a late-reported rematch takes its
  VOD back). Once it is gone, they stay as they are.
- **Committed data holds YouTube's ids only:** `matchId`, `videoId`, `channelId`, for each full match and highlights. Titles, lengths and publish times
  stay in the job's local state, are used only to match, and go `KEEP_UPLOADS_DAYS` (14) after they were last read.
  Nothing is computed from YouTube data beyond that match (no lengths turned into map counts, nothing from chapters).
- **YouTube's 30-day rule:** each linked video, highlights too, is re-read with `videos.list` every `REFRESH_DAYS` (7). One YouTube no
  longer returns (deleted, private) or that moved channel is dropped, and any link last read `MAX_AGE_DAYS` (30) ago
  is dropped even when the refresh fails. A dropped highlight leaves its match's full VOD as it is, and the Watch page
  links that directly again. A new link meets the same bar: an upload read `REFRESH_DAYS` ago is read
  again first, and one past `KEEP_UPLOADS_DAYS` is pruned before matching.
- **Stale data is how this breaks:** a status that lags, one API down while the other answers, the job off for days,
  a video deleted since its read, a link stored before what now rules it out (a second candidate, a meeting reported
  late). A change to the matcher or the job checks each and tests the ones it touches, over two runs where a stored
  link is involved: a rule a cold run keeps can still let a stored link through.
- **No spoilers before the click:** what shows a VOD shows the site's own card and a deep link, never YouTube's
  thumbnail, length or chapters (`AGENTS.md`).
