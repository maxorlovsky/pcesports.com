import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fetchRecapStages } from '../matches/index.ts';
import { assess, DAY, MAX_WINDOW, REPOSITORY, type Notice, type Recap } from './compare.ts';
import { finishedEvents, type Stage } from './events.ts';
import { invitationReleases } from './releases.ts';

// Keep the git objects outside the checkout. A single fetch discovers new releases and corrections to old files.
export async function refreshRecaps(dir: string, token: string, now: Date, previous: Recap[], request = globalThis.fetch, source = REPOSITORY) {
  const start = new Date('2026-06-01T00:00:00Z');
  const { items, requests } = await fetchRecapStages<Stage>({ token, from: start, to: now, fetch: request });
  const events = new Map(previous.map((r) => [r.event.id, r.event]));
  const notices: Notice[] = [];
  for (const event of finishedEvents(items, now, notices)) events.set(event.id, event);
  const repo = join(dir, 'vrs.git');
  if (!existsSync(repo)) execFileSync('git', ['init', '--bare', '--quiet', repo], { stdio: 'pipe' });
  execFileSync('git', ['-C', repo, 'fetch', '--quiet', '--no-tags', source, '+HEAD:refs/heads/releases'], { stdio: 'pipe', timeout: 120_000 });
  execFileSync('git', ['-C', repo, 'symbolic-ref', 'HEAD', 'refs/heads/releases'], { stdio: 'pipe' });
  const releases = invitationReleases(repo, '2026-04-01');
  const recaps: Recap[] = [];
  const unresolved: string[] = [];
  for (const event of events.values()) {
    const old = previous.find((r) => r.event.id === event.id);
    const open = notices.findIndex((n) => n.id === event.id);
    // A partial stage response cannot revoke a previously confirmed finish.
    if (open !== -1 && old) notices.splice(open, 1);
    if (old?.rows.length) {
      const window = releases.filter((r) => r.date >= old.earlier && r.date <= old.later);
      if (window[0]?.date === old.earlier && window.at(-1)?.date === old.later &&
          window.some((r) => r.modified + 3 * DAY > now.getTime())) {
        recaps.push(old);
        continue;
      }
    }
    const recap = assess(event, releases, now, undefined, unresolved);
    if (typeof recap === 'string') {
      if (recap !== 'ineligible' && now.getTime() <= Date.parse(event.end) + MAX_WINDOW) notices.push({ id: event.id, name: event.name, reason: recap });
      if (old) recaps.push({ ...old, rows: [], unavailable: recap });
    } else recaps.push(recap);
  }
  recaps.sort((a, b) => b.event.end.localeCompare(a.event.end) || b.event.id - a.event.id);
  notices.sort((a, b) => Number(b.reason === 'open') - Number(a.reason === 'open') || b.id - a.id);
  return { recaps, notices, requests, unresolved };
}

export const refreshDue = (last: string | null, now: Date) => !last || now.getTime() - Date.parse(last) >= DAY;
