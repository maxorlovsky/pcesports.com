// The list the Watch page shows, as the data job writes it (data/watch.json): finished tier-1 matches with an official
// VOD, in order, each with what the page shows and nothing else. No score, winner, map count, rating or stakes goes
// in it: the build ships what it reads from here.
import { eventOf, startOf } from '../matches/index.ts';
import type { Match } from '../matches/index.ts';
import type { HighlightLink, VodLink } from '../vods/index.ts';
import { replay } from './elo.ts';
import type { Result } from './elo.ts';
import { LABELS, LIST_DAYS } from './page.ts';
import type { Label } from './page.ts';
import { rate, roundOf } from './rating.ts';
import type { StrengthScale } from './rating.ts';

const DAY = 24 * 3600 * 1000;

/**
 * The strength scale is read from the tier s and a results of this many days before now: the window the rating was
 * measured on. Ratings drift up over a year as new teams join below, so a shorter or longer one moves the labels.
 */
export const SCALE_DAYS = 250;

export interface WatchEntry {
  matchId: number;
  /** When the match began. */
  start: string;
  /** "IEM Beijing 2026". */
  event: string;
  /** "Playoffs · Semifinal 1". */
  stage: string;
  teams: [string, string];
  label: Label;
  /** The official full-match VOD on YouTube. */
  videoId: string;
  /** The organiser's official highlights on YouTube, when it posts them; older data never has them. */
  highlightId?: string;
}

/** `data/watch.json`. */
export interface WatchData {
  source: string;
  entries: WatchEntry[];
}

/** The median and 90th percentile of both teams' average rating, over the results of the last `SCALE_DAYS`. */
export function strengthScale(results: Result[], before: ReturnType<typeof replay>, now: Date): StrengthScale {
  const from = now.getTime() - SCALE_DAYS * DAY;
  const averages = results
    .filter((result) => Date.parse(result.at) >= from)
    .map((result) => {
      const ratings = before.get(result.id)?.ratings;
      return ratings ? (ratings.get(result.teams[0])! + ratings.get(result.teams[1])!) / 2 : NaN;
    })
    .filter((average) => !Number.isNaN(average))
    .sort((a, b) => a - b);
  const at = (share: number) => averages[Math.floor(share * (averages.length - 1))] ?? 0;
  return { median: at(0.5), top: at(0.9) };
}

/**
 * Every finished, played match with a VOD that began in the `LIST_DAYS` before `now`, rated: by label, then by stakes
 * (known before the match, so the order says no more than the label does), then newest first. Only those days: a
 * match ageing out changes the data, so the job publishes and the site is built again without it. A match's official
 * highlights go with its entry; they never put a match in the list or change its place.
 */
export function watchEntries(matches: Match[], links: VodLink[], results: Result[], now: Date, highlights: HighlightLink[] = []): WatchEntry[] {
  const before = replay(results);
  const scale = strengthScale(results, before, now);
  const videos = new Map(links.map((link) => [link.matchId, link.videoId]));
  const highlightOf = new Map(highlights.map((link) => [link.matchId, link.videoId]));
  const rated = [];
  for (const match of matches) {
    const videoId = videos.get(match.id);
    const start = startOf(match);
    const rating = videoId && start && inList(start, now) ? rate(match, before.get(match.id), scale) : null;
    const [home, away] = match.teams;
    if (!rating || !videoId || !start || !home || !away) continue;
    const round = roundOf(match);
    const highlightId = highlightOf.get(match.id);
    rated.push({
      stakes: rating.stakes,
      entry: {
        matchId: match.id,
        start,
        event: eventOf(match),
        stage: round ? `${match.stage} · ${round}` : match.stage,
        teams: [home.name, away.name] as [string, string],
        label: rating.label,
        videoId,
        ...(highlightId ? { highlightId } : {}),
      },
    });
  }
  return rated
    .sort((a, b) => LABELS.indexOf(a.entry.label) - LABELS.indexOf(b.entry.label) || b.stakes - a.stakes || b.entry.start.localeCompare(a.entry.start) || a.entry.matchId - b.entry.matchId)
    .map(({ entry }) => entry);
}

/** What one entry of the page shows, and the match's id: nothing more reaches the page's HTML or its payload. */
export interface ShownEntry {
  /** PandaScore's id: the match's identity, which a replaced upload keeps (the visitor's watched replays are kept by it). */
  matchId: number;
  videoId: string;
  /** Its official highlights: with them the card offers both cuts, without them it links the full match alone. */
  highlightId?: string;
  date: string;
  event: string;
  stage: string;
  teams: [string, string];
  label: Label;
}

/**
 * What a card shows of one match: the shortlist's entries, and the Saved view's replays. A card with neither video
 * says its replay is unavailable; with highlights only, it links those.
 */
export interface CardEntry {
  matchId: number;
  videoId?: string;
  highlightId?: string;
  date: string;
  event: string;
  stage: string;
  teams: [string, string];
}

/** Whether a match that began at `start` belongs to the list of the `LIST_DAYS` before `now`. */
export function inList(start: string, now: Date): boolean {
  const at = Date.parse(start);
  return at >= now.getTime() - LIST_DAYS * DAY && at <= now.getTime();
}

/** The entries of the `LIST_DAYS` before `now` (the build's time), in the data's order, cut to what the page shows. */
export function recentEntries(entries: WatchEntry[], now: Date): ShownEntry[] {
  return entries
    .filter((entry) => inList(entry.start, now))
    .map(({ matchId, videoId, highlightId, start, event, stage, teams, label }) => ({ matchId, videoId, ...(highlightId ? { highlightId } : {}), date: start.slice(0, 10), event, stage, teams, label }));
}
