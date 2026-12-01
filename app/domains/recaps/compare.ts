import ALIASES from './aliases.json' with { type: 'json' };
import { LIST_DAYS } from '../watch/index.ts';

export const DAY = 86400000;
export const MAX_WINDOW = 70 * DAY;
export interface Event {
  id: number
  name: string
  start: string
  end: string
  teams: string[]
  lastStage: number
}
export interface Standing {
  name: string
  rank: number
  points: number
  players: string[]
  path: string
  matches: { date: string, opponent: string }[]
}
export interface Release {
  date: string
  commit: string
  modified: number
  teams: Standing[]
  valid: boolean
}
export interface Row {
  team: string
  before: string | null
  after: string | null
  earlierUnconfirmed?: boolean
  movement: string
}
export const availability = {
  open: 'Event completion has not been confirmed.',
  missing: 'No usable pair of Valve releases covers this event.',
  waiting: 'Waiting for a usable Valve release that includes the final day.',
  delayed: 'Valve has published the releases. Check back in a few days for the comparison.',
  unresolved: 'Roster identities could not be confirmed for a top-eight comparison.',
  outside: 'No confirmed participant ranked in the global top eight on either date.',
  ineligible: 'The final stage does not qualify for an automatic recap.',
};
export type Reason = keyof typeof availability;
export interface Notice { id: number, name: string, reason: Reason }
export interface Recap {
  event: Event
  earlier: string
  later: string
  commits: string[]
  incompleteIdentities?: boolean
  unavailable?: Reason
  rows: Row[]
}
export const REPOSITORY = 'https://github.com/ValveSoftware/counter-strike_regional_standings';
export const recapPath = (id: number) => `/recaps/${id}`;
export const recapEventName = (name: string) => name.match(/^IEM (.+ Major) \d{4}$/)?.[1] ?? name;
type Alias = { name: string, player: string };
const aliases: Record<string, string | Alias> = ALIASES;

function predecessor(team: Standing, earlier: Standing[]) {
  const shared = earlier.map((row) => ({ row, count: row.players.filter((player) => team.players.includes(player)).length }))
    .filter(({ count }) => count >= 3).sort((a, b) => b.count - a.count);
  if (shared[0] && shared[0].count !== shared[1]?.count) return shared[0].row;
}

export function valveName(team: string) {
  const alias = aliases[team];
  return typeof alias === 'string' ? alias : alias?.name ?? team;
}

export function assess(event: Event, releases: Release[], now: Date, names = aliases, unresolved?: string[]): Recap | Reason {
  if (!event.lastStage || event.lastStage > 10) return 'ineligible';
  const participants = event.teams.map((team) => {
    const alias = names[team] ?? team;
    return { team, name: (typeof alias === 'string' ? alias : alias.name).toLowerCase(), player: typeof alias === 'string' ? null : alias.player.toLowerCase() };
  });
  const opponents = new Set(participants.map(({ name }) => name));
  const played = (row: Standing, start: string) => row.matches.some((m) => m.date >= start && m.date <= event.end && opponents.has(m.opponent));
  const contains = (r: Release, start: string) => r.teams.some((t) => opponents.has(t.name.toLowerCase()) && played(t, start));
  const at = releases.findIndex((r) => r.valid && contains(r, event.end));
  if (at < 0) {
    // Even a release after the final can lack its games until a later release or correction.
    return releases.length && now.getTime() <= Date.parse(event.end) + MAX_WINDOW ? 'waiting' : 'missing';
  }
  if (at === 0) return 'missing';
  const later = releases[at]!;
  const earlier = releases.slice(Math.max(0, at - 2), at).findLast((r) => r.valid && !contains(r, event.start));
  if (!earlier || Date.parse(later.date) - Date.parse(earlier.date) > MAX_WINDOW) return 'missing';
  if (now.getTime() < Math.max(later.modified, earlier.modified) + 3 * DAY ||
    now.getTime() < Date.parse(later.date) + LIST_DAYS * DAY) return 'delayed';

  const standingsNames = new Set(later.teams.map((t) => t.name.toLowerCase()));
  const missing = participants.filter((p) => !standingsNames.has(p.name)).map((p) => p.team);
  if (missing.length) unresolved?.push(`${event.name}: no Valve row by name for ${missing.join(', ')}; check these opponent aliases when a participant has no matching game.`);
  const prior = new Map(later.teams.map((team) => [team, predecessor(team, earlier.teams)]));
  const claims = new Map<Standing, number>();
  for (const row of prior.values()) if (row) claims.set(row, (claims.get(row) ?? 0) + 1);
  const link = (release: Release, row: Standing) => row.path ? `${REPOSITORY}/blob/${release.commit}/${row.path}` : null;
  let incompleteIdentities = false;
  const rows = participants.flatMap(({ team, name, player }) => {
    const candidates = later.teams.filter((t) => t.name.toLowerCase() === name && played(t, event.start) && (!player || t.players.includes(player)));
    const after = candidates[0];
    if (!after || candidates.length !== 1) {
      incompleteIdentities = true;
      if (standingsNames.has(name)) unresolved?.push(`${event.name}: ${team} (${candidates.length} matching Valve rows)`);
      return [];
    }
    const old = prior.get(after);
    const before = old && claims.get(old) === 1 ? old : undefined;
    if (after.rank > 8 && (!before || before.rank > 8)) return [];
    const diff = before ? after.points - before.points : 0;
    const movement = before ? `#${before.rank} -> #${after.rank}, ${diff >= 0 ? '+' : ''}${diff} points` : `#${after.rank}, ${after.points} points`;
    return [{ rank: after.rank, row: { team, movement, earlierUnconfirmed: !before, before: before ? link(earlier, before) : null, after: link(later, after) } }];
  }).sort((a, b) => a.rank - b.rank).slice(0, 10).map(({ row }) => row);
  return rows.length ? { event, earlier: earlier.date, later: later.date, commits: [earlier.commit, later.commit], rows, incompleteIdentities } : incompleteIdentities ? 'unresolved' : 'outside';
}

export function compare(event: Event, releases: Release[], now: Date, names = aliases, unresolved?: string[]): Recap | null {
  const result = assess(event, releases, now, names, unresolved);
  return typeof result === 'string' ? null : result;
}
