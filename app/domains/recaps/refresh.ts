import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fetchRecapStages } from '../matches/index.ts';
import { compare, DAY, REPOSITORY, type Recap } from './compare.ts';
import { finishedEvents, type Stage } from './events.ts';
import { invitationReleases } from './releases.ts';

// Keep the git objects outside the checkout. A single fetch discovers new releases and corrections to old files.
export async function refreshRecaps(dir: string, token: string, now: Date, previous: Recap[], request = globalThis.fetch, source = REPOSITORY) {
  const start = new Date('2026-06-01T00:00:00Z');
  const { items, requests } = await fetchRecapStages<Stage>({ token, from: start, to: now, fetch: request });
  const events = new Map(previous.map((r) => [r.event.id, r.event]));
  for (const event of finishedEvents(items, now)) if (event.start >= '2026-06-02') events.set(event.id, event);
  const repo = join(dir, 'vrs.git');
  if (!existsSync(repo)) execFileSync('git', ['init', '--bare', '--quiet', repo]);
  execFileSync('git', ['-C', repo, 'fetch', '--quiet', '--no-tags', source, '+HEAD:refs/heads/releases'], { timeout: 120_000 });
  execFileSync('git', ['-C', repo, 'symbolic-ref', 'HEAD', 'refs/heads/releases']);
  const releases = invitationReleases(repo, '2026-04-01');
  const recaps: Recap[] = [];
  const unresolved: string[] = [];
  for (const event of events.values()) {
    const old = previous.find((r) => r.event.id === event.id);
    if (old) {
      const window = releases.filter((r) => r.date >= old.earlier && r.date <= old.later);
      if (window[0]?.date === old.earlier && window.at(-1)?.date === old.later &&
          window.some((r) => r.modified + 3 * DAY > now.getTime())) {
        recaps.push(old);
        continue;
      }
    }
    const recap = compare(event, releases, now, undefined, unresolved);
    if (recap) recaps.push(recap);
    else if (old) recaps.push({ ...old, rows: [] });
  }
  recaps.sort((a, b) => b.event.end.localeCompare(a.event.end) || b.event.id - a.event.id);
  return { recaps, requests, unresolved };
}

export const refreshDue = (last: string | null, now: Date) => !last || now.getTime() - Date.parse(last) >= DAY;
