import { WATCHED_KEY, markWatched, parseWatched } from '../watched.ts';

const PROBE_KEY = `${WATCHED_KEY}.probe`;

/**
 * The visitor's watched replays, from the browser's local storage. Nothing is read before mount, so a prerendered page
 * holds no mark, and `available` stays false where storage can't be read or written (blocked, or no room): the page
 * then shows no watched controls, as without JavaScript.
 */
export function useWatched() {
  const available = shallowRef(false);
  const ids = shallowRef<number[]>([]);

  onMounted(() => {
    try {
      const stored = localStorage.getItem(WATCHED_KEY);
      localStorage.setItem(PROBE_KEY, '1');
      localStorage.removeItem(PROBE_KEY);
      ids.value = parseWatched(stored);
      available.value = true;
    } catch {
      // Storage blocked: no watched controls
    }
  });

  /**
   * Marks a match watched or not. The write starts from what storage holds now, so a mark made in another tab since
   * this page loaded isn't lost; this page shows only its own change.
   */
  function setWatched(matchId: number, watched: boolean) {
    ids.value = markWatched(ids.value, matchId, watched);
    try {
      localStorage.setItem(WATCHED_KEY, JSON.stringify(markWatched(parseWatched(localStorage.getItem(WATCHED_KEY)), matchId, watched)));
    } catch {
      // Storage failed since the page loaded: the mark holds for this visit only
    }
  }

  return {
    available: readonly(available),
    watched: computed(() => new Set(ids.value)),
    setWatched,
  };
}
