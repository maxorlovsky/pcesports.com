import { SAVED_KEY, markSaved, parseSaved } from '../saved.ts';
import type { SavedReplay } from '../saved.ts';

const PROBE_KEY = `${SAVED_KEY}-probe`;

/**
 * The visitor's saved replays, from the browser's local storage. Nothing is read before mount, so a prerendered page
 * holds none, and `available` stays false where storage can't be read or written (blocked, or no room): the pages then
 * show no Save controls. `ready` turns true once the page has tried.
 */
export function useSaved() {
  const available = shallowRef(false);
  const ready = shallowRef(false);
  const list = shallowRef<SavedReplay[]>([]);

  onMounted(() => {
    try {
      const stored = localStorage.getItem(SAVED_KEY);
      localStorage.setItem(PROBE_KEY, '1');
      localStorage.removeItem(PROBE_KEY);
      list.value = parseSaved(stored);
      available.value = true;
    } catch {
      // Storage blocked: no Save controls
    }
    ready.value = true;
  });

  /**
   * Saves a replay or removes it. The write starts from what storage holds now, so a save made in another tab since
   * this page loaded isn't lost; this page shows only its own change.
   */
  function setSaved(replay: SavedReplay, saved: boolean) {
    list.value = markSaved(list.value, replay, saved);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(markSaved(parseSaved(localStorage.getItem(SAVED_KEY)), replay, saved)));
    } catch {
      // Storage failed since the page loaded: the change holds for this visit only
    }
  }

  return {
    available: readonly(available),
    ready: readonly(ready),
    list: computed(() => list.value),
    saved: computed(() => new Set(list.value.map((replay) => replay.matchId))),
    setSaved,
  };
}
