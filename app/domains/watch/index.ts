// The watch domain's public entry, plain TypeScript: the data job rates matches and writes the list with it. The Watch
// page reads the list through ./data.ts at build time only (views/WatchPage.vue).
export { RESULTS_DAYS, mergeResults, replay, toResult, winChance } from './elo.ts';
export type { BeforeMatch, Result } from './elo.ts';
export { LABELS, LIST_DAYS } from './page.ts';
export type { Label } from './page.ts';
export { CLOSE_MINUTES, MUST_WATCH, OVERTIME_MINUTES, UPSET_CHANCE, WORTH_A_WATCH, closeness, eventPoints, labelOf, rate, roundOf, stagePoints, strengthPoints } from './rating.ts';
export type { ClosenessInput, Rated, StrengthScale } from './rating.ts';
export { SCALE_DAYS, inList, recentEntries, strengthScale, watchEntries } from './list.ts';
export type { CardEntry, ShownEntry, WatchData, WatchEntry } from './list.ts';
export { WATCH_DATA, replayLinks, shownEntries } from './data.ts';
export { dayRange, eventSections } from './sections.ts';
export type { EventSection, LabelGroup } from './sections.ts';
export { WATCHED_LIMIT, markWatched, parseWatched, watchedCount } from './watched.ts';
export { SAVED_DAYS, SAVED_KEY, SAVED_LIMIT, markSaved, parseSaved, savedCards, savedOf } from './saved.ts';
export type { ReplayLinks, SavedReplay } from './saved.ts';
export { ART_DIR, ART_REGISTRY, bannerOf, crestOf, initialsOf } from './art.ts';
export type { ArtRegistry, Artwork, Crest } from './art.ts';
