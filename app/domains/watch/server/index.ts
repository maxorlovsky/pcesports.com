// Reads the data job's files for a build, on the server only: the Watch page and its Saved view import this at build
// time, so neither the files nor this code reaches the browser, and a build with no data (a pull request's) lists
// nothing.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MATCHES_DATA, startOf } from '../../matches/index.ts';
import type { Match } from '../../matches/index.ts';
import { VODS_DATA } from '../../vods/index.ts';
import type { HighlightLink, VodLink } from '../../vods/index.ts';
import { recentEntries } from '../list.ts';
import type { ShownEntry, WatchData } from '../list.ts';
import { SAVED_DAYS } from '../saved.ts';
import type { ReplayLinks } from '../saved.ts';

const DAY = 24 * 3600 * 1000;

/** Where the data job's file sits, from the repository root a build runs in. */
export const WATCH_DATA = 'app/domains/watch/data/watch.json';

const readJson = <T>(root: string, path: string): T | null => {
  const file = join(root, path);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : null;
};

/** The entries the Watch page shows: those of the last days before `now`, or none without the data file. */
export function shownEntries(now: Date, root = process.cwd()): ShownEntry[] {
  const data = readJson<WatchData>(root, WATCH_DATA);
  return data ? recentEntries(data.entries, now) : [];
}

/**
 * The videos the Saved view may play: the `vods` domain's current links, full matches and highlights, of the matches
 * that began in the `SAVED_DAYS` (the matches data's `KEEP_DAYS`) before `now` (the build's time), by match. Nothing
 * else of a match goes with them. Every link was read from YouTube after its match began, so the cut keeps what the
 * build ships inside YouTube's 30 days even when the data is older than the build; a link whose match the data lacks is
 * left out.
 */
export function replayLinks(now: Date, root = process.cwd()): ReplayLinks[] {
  const vods = readJson<{ vods?: VodLink[]; highlights?: HighlightLink[] }>(root, VODS_DATA);
  const matches = readJson<{ matches?: Match[] }>(root, MATCHES_DATA)?.matches ?? [];
  const kept = new Set(matches.filter((match) => {
    const start = startOf(match);
    const at = start ? Date.parse(start) : NaN;
    return at >= now.getTime() - SAVED_DAYS * DAY && at <= now.getTime();
  }).map((match) => match.id));
  const byId = new Map<number, ReplayLinks>();
  const add = (links: { matchId: number; videoId: string }[] | undefined, key: 'videoId' | 'highlightId') => {
    for (const link of links ?? []) {
      if (!kept.has(link.matchId)) continue;
      byId.set(link.matchId, { ...(byId.get(link.matchId) ?? { matchId: link.matchId }), [key]: link.videoId });
    }
  };
  add(vods?.vods, 'videoId');
  add(vods?.highlights, 'highlightId');
  return [...byId.values()].sort((a, b) => a.matchId - b.matchId);
}
