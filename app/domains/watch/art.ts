// The artwork the Watch page may show: a team's crest once its side is revealed, and an event's banner art. Only art
// the site may show goes in art.json, each file with where it came from and who allowed this use (the README's
// "Artwork"); anything else gets the page's own fallback: a plain crest with the team's initials, its own banner art.
import ART from './art.json' with { type: 'json' };

export interface Artwork {
  /**
   * The names the list may give the team or the event ("Liquid", "Team Liquid"), matched whatever their case: the
   * data's source spells a team differently over time.
   */
  names: string[];
  /** Under `public/art/`, so the page shows `/art/<file>`. */
  file: string;
  /** Where the file came from: an https URL. */
  source: string;
  /** Who allowed the site to show it, how and when: no entry without one. */
  permission: string;
  /** A crest drawn dark, shown on a light tile. */
  light?: boolean;
}

/** What a revealed side shows of a team's crest. */
export interface Crest {
  src: string;
  light: boolean;
}

export interface ArtRegistry {
  crests: Artwork[];
  banners: Artwork[];
}

/** The artwork the page may show, `art.json`. */
export const ART_REGISTRY: ArtRegistry = ART;

/** The folder of `public/` the files sit in. */
export const ART_DIR = 'public/art';

const find = (list: Artwork[], name: string) => list.find((art) => art.names.some((other) => other.toLowerCase() === name.toLowerCase()));

/** The team's crest (`/art/<file>`), or null: the page shows its initials instead. */
export function crestOf(team: string, registry: ArtRegistry = ART_REGISTRY): Crest | null {
  const art = find(registry.crests, team);
  return art ? { src: `/art/${art.file}`, light: art.light ?? false } : null;
}

/** `/art/<file>` of the event's banner art, or null: the page shows its own. */
export function bannerOf(event: string, registry: ArtRegistry = ART_REGISTRY): string | null {
  const art = find(registry.banners, event);
  return art ? `/art/${art.file}` : null;
}

/** Words a crest's initials skip, unless the name has no other: "Team Liquid" is "L", "Ninjas in Pyjamas" "NP". */
const FILLER = new Set(['team', 'the', 'esports', 'esport', 'gaming', 'club', 'in', 'of', 'and']);

/** A crest's initials, at most two: "Natus Vincere" is "NV", "Team Liquid" "L", "MOUZ" "M", "100 Thieves" "1T". */
export function initialsOf(team: string): string {
  const words = team.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const kept = words.filter((word) => !FILLER.has(word.toLowerCase()));
  return (kept.length ? kept : words).slice(0, 2).map((word) => [...word][0]?.toUpperCase()).join('') || '?';
}
