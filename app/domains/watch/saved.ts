// The replays a visitor saved for later, as the Watch page keeps them in the browser's local storage: each match by
// PandaScore's id, with what its card showed (event, stage, day, teams), so the Saved view can still name a match whose
// video has gone. Never a YouTube id: what plays comes from the build's current links only (`data.ts`, `replayLinks`).
// Plain, so the tests read the rules in Node; `ui/useSaved.ts` does the reading and writing in the browser.
import { KEEP_DAYS } from '../matches/index.ts';
import type { CardEntry } from './list.ts';

/** The local storage key. */
export const SAVED_KEY = 'pcesports-saved';

/**
 * A saved replay plays for as long as the data keeps its match's links: the matches data keeps a match this many days
 * after it began, and the Saved view plays only the links of those (`replayLinks`).
 */
export const SAVED_DAYS = KEEP_DAYS;

/** How many saved replays are kept, the newest saved: one more save drops the oldest. Nothing else removes an entry. */
export const SAVED_LIMIT = 100;

/** One saved replay, as storage holds it. */
export interface SavedReplay {
  matchId: number;
  event: string;
  stage: string;
  /** The match's day, `YYYY-MM-DD`. */
  date: string;
  teams: [string, string];
}

/** A match's videos as the build has them now: its full match, its official highlights, or both. */
export interface ReplayLinks {
  matchId: number;
  videoId?: string;
  highlightId?: string;
}

/** Longer than anything PandaScore names an event, a stage or a team: a longer one is no record this page wrote. */
const MAX_TEXT = 200;
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= MAX_TEXT;
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/** One stored record, checked field by field and cut to the fields this page writes; anything else is none. */
function toSaved(value: unknown): SavedReplay | null {
  if (!value || typeof value !== 'object') return null;
  const { matchId, event, stage, date, teams } = value as Record<string, unknown>;
  if (!Number.isSafeInteger(matchId) || (matchId as number) <= 0) return null;
  if (!isText(event) || !isText(stage) || !isDay(date)) return null;
  if (!Array.isArray(teams) || teams.length !== 2) return null;
  const [first, second] = teams as unknown[];
  if (!isText(first) || !isText(second)) return null;
  return { matchId: matchId as number, event, stage, date, teams: [first, second] };
}

/**
 * The stored replays, newest saved last: anything that isn't a stored list (nothing, corrupt JSON, another shape) reads
 * as none, and a record that isn't one this page wrote is left out. A match saved twice counts once, as its last save.
 */
export function parseSaved(raw: string | null): SavedReplay[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const byId = new Map<number, SavedReplay>();
  for (const replay of value.map(toSaved)) {
    if (!replay) continue;
    byId.delete(replay.matchId);
    byId.set(replay.matchId, replay);
  }
  return [...byId.values()].slice(-SAVED_LIMIT);
}

/** `list` with `replay` saved (as the newest) or removed. */
export function markSaved(list: readonly SavedReplay[], replay: SavedReplay, saved: boolean): SavedReplay[] {
  const rest = list.filter((other) => other.matchId !== replay.matchId);
  return (saved ? [...rest, replay] : rest).slice(-SAVED_LIMIT);
}

/** What storage keeps of a card's match: what the card showed, never its videos. */
export function savedOf({ matchId, event, stage, date, teams }: CardEntry): SavedReplay {
  return { matchId, event, stage, date, teams: [teams[0], teams[1]] };
}

/**
 * The Saved view's cards, newest saved first: each as storage keeps it, with the videos the build has for its match
 * now. A match the build has none for (its video removed, past the days its link is kept, its channel taken off the
 * whitelist) is a card with neither: its replay is unavailable, and the visitor can still remove it.
 */
export function savedCards(saved: readonly SavedReplay[], links: readonly ReplayLinks[]): CardEntry[] {
  const byId = new Map(links.map((link) => [link.matchId, link]));
  return [...saved].reverse().map((replay) => {
    const link = byId.get(replay.matchId);
    return {
      ...replay,
      teams: [replay.teams[0], replay.teams[1]] as [string, string],
      ...(link?.videoId ? { videoId: link.videoId } : {}),
      ...(link?.highlightId ? { highlightId: link.highlightId } : {}),
    };
  });
}
