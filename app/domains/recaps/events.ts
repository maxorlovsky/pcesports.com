import { organizerOf, TIER_ONE } from '../matches/index.ts';
import { MAX_WINDOW, type Event, type Notice } from './compare.ts';

export const FIRST_EVENT = '2026-06-02';
export interface Stage {
  begin_at?: string
  serie_id: number
  league: { name: string }
  serie: { full_name: string, end_at: string | null }
  tier: string
  teams: { name: string }[]
  matches: { status: string, begin_at: string | null, end_at: string | null }[]
}
const pacific = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
export function finishedEvents(stages: Stage[], now: Date, notices: Notice[]): Event[] {
  const events: Event[] = [];
  for (const group of Object.values(Object.groupBy(stages, (s) => s.serie_id))) {
    if (!group?.length) continue;
    const first = group[0]!;
    if (!organizerOf(first.league.name) || !TIER_ONE.includes(first.tier)) continue;
    const matches = group.flatMap((stage) => stage.matches).filter((m) => m.status !== 'canceled');
    if (!matches.length) continue;
    const start = matches.map((m) => m.begin_at).filter((d): d is string => !!d).sort()[0] ??
      group.map((s) => s.begin_at).filter((d): d is string => !!d).sort()[0];
    if (!start || pacific(start) < FIRST_EVENT) continue;
    const name = `${first.league.name} ${first.serie.full_name}`;
    if (!first.serie.end_at || Date.parse(first.serie.end_at) > now.getTime() ||
        matches.some((m) => m.status !== 'finished' || !m.begin_at || !m.end_at)) {
      // A stale unfinished match can outlive the series, including one with no recorded end.
      const lastActivity = matches.flatMap((m) => [m.begin_at, m.end_at]).concat(first.serie.end_at, start)
        .filter((d): d is string => !!d).map(Date.parse);
      if (now.getTime() <= Math.max(...lastActivity) + MAX_WINDOW) notices.push({ id: first.serie_id, name, reason: 'open' });
      continue;
    }
    const end = matches.map((m) => m.end_at!).sort().at(-1)!;
    const finalStage = group.find((s) => s.matches.some((m) => m.end_at === end))!;
    events.push({ id: first.serie_id, name, start: pacific(matches.map((m) => m.begin_at!).sort()[0]!),
      end: pacific(end), lastStage: finalStage.teams.length, teams: [...new Set(group.flatMap((s) => s.teams.map((t) => t.name)))].sort() });
  }
  return events;
}
