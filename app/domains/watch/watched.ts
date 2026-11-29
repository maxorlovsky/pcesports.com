// The replays a visitor has marked watched, as the Watch page keeps them in the browser's local storage: PandaScore's
// match ids, a JSON array, newest last. Keyed by the match, not the video, so a replaced upload keeps its mark. Plain,
// so the tests read the rules in Node; `ui/useWatched.ts` does the reading and writing in the browser.

/** The local storage key. */
export const WATCHED_KEY = 'pcesports-watched';

/** How many marks are kept, the newest: the list shows a week of matches, so older marks only take space. */
export const WATCHED_LIMIT = 200;

/** The stored marks; anything that isn't a stored list (nothing, corrupt JSON, another shape) reads as none. */
export function parseWatched(raw: string | null): number[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const ids = value.filter((id): id is number => Number.isSafeInteger(id) && id > 0);
  return [...new Set(ids)].slice(-WATCHED_LIMIT);
}

/** `ids` with `matchId` marked watched (as the newest) or not. */
export function markWatched(ids: readonly number[], matchId: number, watched: boolean): number[] {
  const rest = ids.filter((id) => id !== matchId);
  return (watched ? [...rest, matchId] : rest).slice(-WATCHED_LIMIT);
}

/** How many of the listed matches are marked: a mark for a match no longer listed doesn't count. */
export function watchedCount(listed: readonly number[], marked: ReadonlySet<number>): number {
  return new Set(listed.filter((id) => marked.has(id))).size;
}

/** Up to this many listed matches, the progress bar has a segment each; above, one track fills. */
export const PROGRESS_STEPS = 12;
