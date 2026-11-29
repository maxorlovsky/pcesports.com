// The artwork the Watch page may show: a team's crest once its side is revealed, and an event's banner art. Only
// cleared art goes in art.json, each file with where it came from and who allowed this use (the README's "Artwork");
// anything else gets the page's own fallback: a plain crest with the team's initials, the page's own banner art.
import ART from './art.json' with { type: 'json' };

export interface Artwork {
  /** The team's name or the event's, exactly as the list writes it ("Team Liquid", "IEM Beijing 2026"). */
  name: string;
  /** Under `public/art/`, so the page shows `/art/<file>`. */
  file: string;
  /** Where the file came from: an https URL. */
  source: string;
  /** Who allowed the site to show it, how and when: no entry without one. */
  permission: string;
}

export interface ArtRegistry {
  crests: Artwork[];
  banners: Artwork[];
}

/** The cleared artwork, `art.json`. */
export const ART_REGISTRY: ArtRegistry = ART;

/** The folder of `public/` the files sit in. */
export const ART_DIR = 'public/art';

const find = (list: Artwork[], name: string) => list.find((art) => art.name === name);

/** `/art/<file>` of the team's cleared crest, or null: the page shows its initials instead. */
export function crestOf(team: string, registry: ArtRegistry = ART_REGISTRY): string | null {
  const art = find(registry.crests, team);
  return art ? `/art/${art.file}` : null;
}

/** `/art/<file>` of the event's cleared banner art, or null: the page shows its own. */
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
