// Links a match to its full-match VOD, and to its official highlights where the organiser posts them: the experiment's
// matcher (docs/feasibility/cs2-data-and-vods.md section 2), with the rematch guard the report proposes.
import { eventOf, startOf } from '../matches/index.ts';
import type { Match, Team } from '../matches/index.ts';
import ALIASES from './aliases.json' with { type: 'json' };
import CHANNELS from './channels.json' with { type: 'json' };
import type { Upload } from './youtube.ts';

const HOUR = 3600 * 1000;
/** A VOD goes up after its match starts; organisers upload within hours (2 to 6 in the report), so 3 days is generous. */
export const PUBLISH_WINDOW_HOURS = 72;
/** Shorter is a clip or a Short, longer a whole broadcast day: neither is one match. */
const MIN_VOD_SECONDS = 20 * 60;
const MAX_VOD_SECONDS = 6 * 3600;
/**
 * Official highlights run from minutes to over an hour (a long best-of-three), so their length can't tell them from a
 * full match: the channel and the title do. Shorter than this is a Short or a single play.
 */
const MIN_HIGHLIGHT_SECONDS = 3 * 60;
/** A match without a VOD this long after its start is listed in the job's report. */
export const MISSING_AFTER_HOURS = 12;

export interface Channel {
  id: string;
  name: string;
  handle: string;
  organizers: string[];
  role: string;
  uploads: string;
  linkedFrom?: string;
  featuredBy?: string;
  verified: string;
}

/** The whitelist (channels.json). */
export const CHANNELS_LIST: Channel[] = CHANNELS.channels;
/** The channels holding full-match VODs: the only ones a full match is linked from. */
export const VOD_CHANNELS: Channel[] = CHANNELS_LIST.filter((channel) => channel.role === 'vods');
/** The channels holding the organisers' official highlights: the only ones a highlight is linked from. */
export const HIGHLIGHT_CHANNELS: Channel[] = CHANNELS_LIST.filter((channel) => channel.role === 'highlights');
/** Every channel the job reads uploads from, and re-checks daily. */
export const POLLED_CHANNELS: Channel[] = [...VOD_CHANNELS, ...HIGHLIGHT_CHANNELS];
const MANUAL_ALIASES: Record<string, string[]> = ALIASES.aliases;

/** Where the data job's links file sits, from the repository root (the `data` branch; git ignores the folder here). */
export const VODS_DATA = 'app/domains/vods/data/vods.json';

/** A match's VOD as the data job stores it (`app/domains/vods/data/vods.json`): YouTube's ids and nothing else. */
export interface VodLink {
  matchId: number;
  videoId: string;
  channelId: string;
}

/**
 * A match's official highlights as the data job stores them (`vods.json`'s `highlights`, which older data lacks):
 * YouTube's ids and nothing else, from a highlights channel only.
 */
export interface HighlightLink {
  matchId: number;
  videoId: string;
  channelId: string;
}

export const norm = (text: string): string => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

const GENERIC = /^(team|esports|gaming|clan|cs|go|club)$/;
const core = (name: string) => name.split(' ').filter((word) => !GENERIC.test(word)).join(' ');

/** Every spelling a title may use for a team: its name, acronym and slug, each without generic words and spaces, and its aliases. */
export function spellings(team: Team, aliases: Record<string, string[]> = MANUAL_ALIASES): Set<string> {
  const out = new Set<string>();
  for (const raw of [team.name, team.acronym, team.slug, ...(aliases[team.slug] ?? [])]) {
    if (!raw) continue;
    const name = norm(raw);
    for (const form of [name, core(name)]) {
      if (!form) continue;
      out.add(form);
      out.add(form.replace(/ /g, ''));
    }
  }
  return out;
}

type Sides = { left: string; right: string; rest: string };
const sides = (parts: RegExpExecArray | null): Sides | null => (parts ? { left: norm(parts[1] ?? ''), right: norm(parts[2] ?? ''), rest: norm(parts[3] ?? '') } : null);
/** The word a highlights video's title carries; a full match's never does. */
const HIGHLIGHTS_WORD = /\bhighlights?\b/i;

/** "[A] Team A vs. Team B - Event - Stage" -> its two sides and the rest, or null. */
export function splitTitle(title: string): Sides | null {
  const bare = title.replace(/^\s*\[[^\]]*\]\s*/, '');
  return sides(/^(.+?)\s+vs\.?\s+(.+?)\s+[-|–]\s+(.*)$/i.exec(bare));
}

/**
 * "WINNER TO STAGE 2! Team A vs Team B - HIGHLIGHTS - Event - Stage | CS2" (PGL, ESL, StarLadder) or "… - Official
 * Highlights - Event" (BLAST) -> its two sides and the rest, or null. The words before the first "!" are the
 * organiser's hook and are dropped; any other title ("BEST CLUTCHES of …", a single play) is no match's highlights.
 */
export function splitHighlightTitle(title: string): Sides | null {
  const bare = title.replace(/^\s*\[[^\]]*\]\s*/, '').replace(/^[^!]*!\s+/, '');
  return sides(/^(.+?)\s+vs\.?\s+(.+?)\s+[-|–]\s+(?:official\s+)?highlights\s+[-|–]\s+(.*)$/i.exec(bare));
}

const names = (side: string, set: Set<string>) => [side, core(side)].some((form) => form && (set.has(form) || set.has(form.replace(/ /g, ''))));

/** The words of an event name a title must repeat: "IEM Beijing 2026" -> beijing. */
function eventWords(event: string): string[] {
  return norm(event).split(' ').filter((word) => word.length >= 4 && !/^\d+$/.test(word) && !['intel', 'extreme'].includes(word));
}

/** An ISO 8601 duration ("PT1H32M10S", "P0D") in seconds, or null when it isn't one. */
export function durationSeconds(duration: string): number | null {
  const parts = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration);
  if (!parts || duration === 'P' || duration.endsWith('T')) return null;
  const part = (at: number) => Number(parts[at] ?? 0);
  return part(1) * 86400 + part(2) * 3600 + part(3) * 60 + part(4);
}

const lengthWithin = (upload: Upload, min: number, max: number) => {
  if (upload.liveBroadcastContent !== 'none') return false;
  const seconds = durationSeconds(upload.duration);
  return seconds !== null && seconds >= min && seconds <= max;
};

/** A finished upload of full-match length: not a stream still running, a clip or a broadcast day. */
export function isVodLength(upload: Upload): boolean {
  return lengthWithin(upload, MIN_VOD_SECONDS, MAX_VOD_SECONDS);
}

/** A finished upload long enough to be a match's highlights: not a stream still running, a Short or a broadcast day. */
export function isHighlightLength(upload: Upload): boolean {
  return lengthWithin(upload, MIN_HIGHLIGHT_SECONDS, MAX_VOD_SECONDS);
}

/**
 * What tells one kind of video from the other: the channels it comes from, its title's form and its length, and what a
 * doubtful match gets. A full match takes its earliest candidate, as the report measured. Highlights are stricter, since
 * a missed highlight beats a wrong one: a match with more than one candidate gets none, and so does a rematch while
 * the same two teams' meeting before it, within `PUBLISH_WINDOW_HOURS`, has none linked (that meeting's highlights,
 * going up after the rematch began, would read as the rematch's: organisers title both alike).
 */
interface Kind {
  channels: Channel[];
  split: (title: string) => Sides | null;
  length: (upload: Upload) => boolean;
  strict: boolean;
}

const FULL_MATCH: Kind = {
  channels: VOD_CHANNELS,
  // A highlights video on a full-match channel is never the full match, however long.
  split: (title) => (HIGHLIGHTS_WORD.test(title) ? null : splitTitle(title)),
  length: isVodLength,
  strict: false,
};

const HIGHLIGHTS: Kind = { channels: HIGHLIGHT_CHANNELS, split: splitHighlightTitle, length: isHighlightLength, strict: true };

/** The same two teams' meetings that may have been played in the `PUBLISH_WINDOW_HOURS` before this one began. */
function meetingsBefore(match: Match, matches: Match[]): Match[] {
  const start = startOf(match);
  if (!start || match.teams.length !== 2) return [];
  const at = Date.parse(start);
  const pair = pairKey(match);
  return matches.filter((other) => {
    const otherStart = startOf(other);
    if (other.id === match.id || other.teams.length !== 2 || !mayBePlayed(other) || pairKey(other) !== pair || !otherStart) return false;
    const otherAt = Date.parse(otherStart);
    return otherAt < at && otherAt >= at - PUBLISH_WINDOW_HOURS * HOUR;
  });
}

const pairKey = (match: Match) => match.teams.map((team) => team.id).sort((a, b) => a - b).join('-');

/** A match that was or is being played, the only kind with a VOD: not one yet to start, postponed, canceled or forfeited. */
const played = (match: Match) => ['running', 'finished'].includes(match.status) && !match.forfeit;
/**
 * A match that may have been played, as far as the stored data can tell: all but a canceled or forfeited one. A
 * status can be behind (PandaScore down for a while), so a rematch still marked as yet to start may well have its VOD
 * up already.
 */
const mayBePlayed = (match: Match) => match.status !== 'canceled' && !match.forfeit;

/**
 * Where a match's VOD may have been published: from its start to `PUBLISH_WINDOW_HOURS` later, and before the same two
 * teams next play each other. Without that guard a rematch's VOD would be linked to the first meeting when the first
 * VOD is missing. Any rematch that may have been played ends the window (a missing VOD beats a wrong one); only a
 * canceled or forfeited one has no VOD to confuse.
 */
function publishWindow(match: Match, matches: Match[]): { from: number; to: number } | null {
  const start = startOf(match);
  if (!start) return null;
  const from = Date.parse(start);
  let to = from + PUBLISH_WINDOW_HOURS * HOUR;
  const pair = pairKey(match);
  for (const other of matches) {
    const otherStart = startOf(other);
    if (other.id === match.id || other.teams.length !== 2 || !mayBePlayed(other) || pairKey(other) !== pair || !otherStart) continue;
    const at = Date.parse(otherStart);
    if (at > from && at < to) to = at;
  }
  return { from, to };
}

/** The uploads that could be this match's VOD, earliest first. */
export function candidates(match: Match, matches: Match[], uploads: Upload[], channelIds: Set<string>): Upload[] {
  return candidatesOf(FULL_MATCH, match, matches, uploads, channelIds);
}

/** The uploads that could be this match's official highlights, earliest first. */
export function highlightCandidates(match: Match, matches: Match[], uploads: Upload[], channelIds: Set<string>): Upload[] {
  return candidatesOf(HIGHLIGHTS, match, matches, uploads, channelIds);
}

function candidatesOf(kind: Kind, match: Match, matches: Match[], uploads: Upload[], channelIds: Set<string>): Upload[] {
  const [teamA, teamB] = match.teams;
  if (!teamA || !teamB || match.teams.length !== 2 || !played(match)) return [];
  const window = publishWindow(match, matches);
  if (!window) return [];
  const first = spellings(teamA);
  const second = spellings(teamB);
  const words = eventWords(eventOf(match));
  const organizerChannels = new Set(kind.channels.filter((channel) => channel.organizers.includes(match.organizer) && channelIds.has(channel.id)).map((channel) => channel.id));

  return uploads
    .filter((upload) => {
      if (!organizerChannels.has(upload.channelId) || !kind.length(upload)) return false;
      const at = Date.parse(upload.publishedAt);
      if (at < window.from || at >= window.to) return false;
      const title = kind.split(upload.title);
      if (!title) return false;
      const teamsNamed = (names(title.left, first) && names(title.right, second)) || (names(title.left, second) && names(title.right, first));
      return teamsNamed && words.some((word) => title.rest.includes(word));
    })
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt) || a.id.localeCompare(b.id));
}

export interface LinkResult<T = VodLink> {
  links: T[];
  /**
   * Matches that had more than one candidate, listed for a look: for a full match the earliest won; highlights link
   * none of them.
   */
  ambiguous: { matchId: number; videoIds: string[] }[];
}

/**
 * Every match's VOD link. A stored link stays while it still fits its match, as far as the job can still tell: the
 * match is there and was played, the channel is whitelisted, and, while the upload is still kept locally, it went
 * public in the match's publish window, which a rematch PandaScore reported late can now cut short. After that the
 * link stays as it is (the job keeps titles only for a while, so an old link can't be re-derived), and the refresh
 * drops it when YouTube no longer returns the video. With `assign` on, each other match gets the earliest candidate no
 * other match holds; the job turns it off when PandaScore failed, as stale matches could take a rematch's VOD.
 * `channelIds` are the VOD channels the whitelist check let through.
 */
export function linkVods(matches: Match[], uploads: Upload[], stored: VodLink[], channelIds: Set<string>, { assign = true } = {}): LinkResult {
  return linkKind(FULL_MATCH, matches, uploads, stored, channelIds, assign);
}

/**
 * Every match's official highlights, by the same rules as `linkVods` with the highlights channels and title, but
 * stricter (`Kind`): a match with more than one candidate gets none, and so does a doubtful rematch. A stored link is
 * held to that on every run while its upload is kept, so a second candidate or a meeting PandaScore reported late
 * takes it away. `stored` is the data's `highlights`, empty in older data.
 */
export function linkHighlights(matches: Match[], uploads: Upload[], stored: HighlightLink[], channelIds: Set<string>, { assign = true } = {}): LinkResult<HighlightLink> {
  return linkKind(HIGHLIGHTS, matches, uploads, stored, channelIds, assign);
}

function linkKind(kind: Kind, matches: Match[], uploads: Upload[], stored: VodLink[], channelIds: Set<string>, assign: boolean): LinkResult {
  const byId = new Map(matches.map((match) => [match.id, match]));
  const uploadsById = new Map(uploads.map((upload) => [upload.id, upload]));
  const whitelisted = new Set(kind.channels.map((channel) => channel.id));
  const fits = (link: VodLink) => {
    const match = byId.get(link.matchId);
    if (!match || !played(match) || !whitelisted.has(link.channelId)) return false;
    const upload = uploadsById.get(link.videoId);
    if (!upload) return true;
    const window = publishWindow(match, matches);
    const at = Date.parse(upload.publishedAt);
    return window !== null && at >= window.from && at < window.to;
  };
  // Only a stored link's ids are carried over.
  const storedLinks = new Map(stored.filter(fits).map(({ matchId, videoId, channelId }) => [matchId, { matchId, videoId, channelId }]));
  const links: VodLink[] = [];
  const linkedMatches = new Set<number>();
  const used = new Set([...storedLinks.values()].map((link) => link.videoId));
  const ambiguous: LinkResult['ambiguous'] = [];
  // A strict kind holds a stored link to its rules while its upload is kept, as a first link: the only candidate,
  // whatever the whitelist check stopped, and every meeting before it linked. One that fails them is matched afresh.
  const sure = (match: Match, link: VodLink) => {
    const found = candidatesOf(kind, match, matches, uploads, whitelisted);
    return found.length === 1 && found[0]?.id === link.videoId && meetingsBefore(match, matches).every((before) => linkedMatches.has(before.id));
  };
  const byStart = [...matches].sort((a, b) => (startOf(a) ?? '').localeCompare(startOf(b) ?? '') || a.id - b.id);
  for (const match of byStart) {
    const kept = storedLinks.get(match.id);
    if (kept) {
      if (!kind.strict || !uploadsById.has(kept.videoId) || sure(match, kept)) {
        links.push(kept);
        linkedMatches.add(match.id);
        continue;
      }
      used.delete(kept.videoId);
    }
    if (!assign) continue;
    const found = candidatesOf(kind, match, matches, uploads, channelIds).filter((upload) => !used.has(upload.id));
    const pick = found[0];
    if (!pick) continue;
    if (found.length > 1) {
      ambiguous.push({ matchId: match.id, videoIds: found.map((upload) => upload.id) });
      if (kind.strict) continue;
    }
    if (kind.strict && meetingsBefore(match, matches).some((before) => !linkedMatches.has(before.id))) continue;
    links.push({ matchId: match.id, videoId: pick.id, channelId: pick.channelId });
    linkedMatches.add(match.id);
    used.add(pick.id);
  }
  links.sort((a, b) => a.matchId - b.matchId);

  return { links, ambiguous };
}

/** Finished matches with a VOD channel for their organiser but no VOD `MISSING_AFTER_HOURS` after their start. */
export function missingVods(matches: Match[], links: VodLink[], now: Date): Match[] {
  const linked = new Set(links.map((link) => link.matchId));
  const covered = new Set(VOD_CHANNELS.flatMap((channel) => channel.organizers));
  return matches.filter((match) => {
    const start = startOf(match);
    return match.status === 'finished' && !match.forfeit && !linked.has(match.id) && covered.has(match.organizer)
      && start !== null && Date.parse(start) <= now.getTime() - MISSING_AFTER_HOURS * HOUR;
  });
}

/** Full-match-length uploads of the VOD channels that no match links. */
export function unmatchedUploads(uploads: Upload[], links: VodLink[]): Upload[] {
  const linked = new Set(links.map((link) => link.videoId));
  const vodChannels = new Set(VOD_CHANNELS.map((channel) => channel.id));
  return uploads.filter((upload) => vodChannels.has(upload.channelId) && isVodLength(upload) && !linked.has(upload.id));
}

/** Uploads of the highlights channels titled as a match's highlights that no match links (a team spelling to add, say). */
export function unmatchedHighlights(uploads: Upload[], links: HighlightLink[]): Upload[] {
  const linked = new Set(links.map((link) => link.videoId));
  const highlightChannels = new Set(HIGHLIGHT_CHANNELS.map((channel) => channel.id));
  return uploads.filter((upload) => highlightChannels.has(upload.channelId) && isHighlightLength(upload) && splitHighlightTitle(upload.title) && !linked.has(upload.id));
}
