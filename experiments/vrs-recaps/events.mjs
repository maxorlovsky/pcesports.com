// Which tier-1 events of a year the recap's release rules keep:
//   PANDASCORE_TOKEN=... node events.mjs --repo <clone of counter-strike_regional_standings> [--year 2026]
// Reads PandaScore's tier `s` and `a` CS2 tournaments that began in the year up to the newest release (cached in
// cache/), groups them by serie (one event), and for each event finds Valve's global releases that hold its matches:
// a match on a participant's details page, against another participant, inside the event's Pacific dates. Team names
// are matched loosely (case, spaces, "Team", "Esports", "Gaming"), so a few teams per event go unfound; the output
// says how many were found. Prints Markdown.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({ options: { repo: { type: 'string' }, year: { type: 'string', default: '2026' } } });
if (!args.repo) {
  console.error('Usage: PANDASCORE_TOKEN=... node events.mjs --repo <clone of counter-strike_regional_standings> [--year 2026]');
  process.exit(2);
}
const git = (...a) => execFileSync('git', ['-C', args.repo, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 });
function readFiles(paths) {
  const out = execFileSync('git', ['-C', args.repo, 'cat-file', '--batch'], { input: paths.map((p) => `HEAD:${p}`).join('\n') + '\n', maxBuffer: 1 << 29 });
  const files = new Map();
  let at = 0;
  for (const path of paths) {
    const eol = out.indexOf(10, at);
    const size = Number(out.subarray(at, eol).toString().split(' ')[2]);
    files.set(path, out.subarray(eol + 1, eol + 1 + size).toString('utf8'));
    at = eol + 1 + size + 1;
  }
  return files;
}
const rows = (md) => md.split('\n').filter((l) => l.startsWith('|')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
const norm = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^team/, '').replace(/(esports|gaming|team|club)$/, '');
const pacific = (iso) => new Date(iso).toLocaleString('fr-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Los_Angeles' });
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// Valve's global releases from December of the year before, read at the repository's HEAD.
const releases = git('ls-tree', '-r', '--name-only', 'HEAD', 'live')
  .split('\n')
  .filter((f) => /standings_global_\d{4}_\d{2}_\d{2}\.md$/.test(f) && f >= `live/${args.year - 1}/standings_global_${args.year - 1}_12`)
  .map((path) => {
    const date = path.match(/(\d{4})_(\d{2})_(\d{2})/).slice(1).join('-');
    const teams = rows(readFiles([path]).get(path))
      .filter((c) => /^\d+$/.test(c[0]))
      .map((c) => ({ name: norm(c[2]), details: path.replace(/[^/]+$/, '') + c[4].match(/\(([^)]+)\)/)[1] }));
    const pages = readFiles(teams.map((t) => t.details));
    for (const t of teams) {
      t.matches = rows(pages.get(t.details)).filter((c) => /^\d+$/.test(c[0]) && /^\d{4}-\d{2}-\d{2}$/.test(c[2])).map((c) => ({ date: c[2], opponent: norm(c[3]) }));
    }
    return { date, teams };
  })
  .sort((a, b) => a.date.localeCompare(b.date));
const newest = releases.at(-1).date;

// PandaScore's tier s and a tournaments, one cached file per page.
const cacheDir = join(dirname(fileURLToPath(import.meta.url)), 'cache');
mkdirSync(cacheDir, { recursive: true });
const tournaments = [];
for (let page = 1; ; page++) {
  const file = join(cacheDir, `pandascore-tournaments-${args.year}-${page}.json`);
  if (!existsSync(file)) {
    if (!process.env.PANDASCORE_TOKEN) throw new Error('PANDASCORE_TOKEN is not set');
    const query = new URLSearchParams({ 'filter[tier]': 's,a', 'range[begin_at]': `${args.year}-01-01T00:00:00Z,${newest}T00:00:00Z`, per_page: '100', page: String(page) });
    const res = await fetch(`https://api.pandascore.co/csgo/tournaments?${query}`, { headers: { Authorization: `Bearer ${process.env.PANDASCORE_TOKEN}` } });
    if (!res.ok) throw new Error(`PandaScore ${res.status}`);
    writeFileSync(file, JSON.stringify(await res.json()));
  }
  const items = JSON.parse(readFileSync(file, 'utf8'));
  tournaments.push(...items);
  if (items.length < 100) break;
}
const series = Object.values(Object.groupBy(tournaments, (t) => t.serie_id))
  .map((list) => ({
    name: `${list[0].league.name} ${list[0].serie.full_name}`,
    start: pacific(list.map((t) => t.begin_at).sort()[0]),
    end: pacific(list.map((t) => t.end_at ?? '').sort().at(-1)),
    teams: new Set(list.flatMap((t) => t.teams.map((x) => norm(x.name)))),
    lastStage: list.toSorted((a, b) => a.begin_at.localeCompare(b.begin_at)).at(-1).teams.length,
  }))
  .filter((s) => s.end && s.end < newest)
  .sort((a, b) => a.start.localeCompare(b.start));

const kept = { consecutive: 0, oneBetween: 0 };
console.log(`# Tier s and a events of ${args.year} (PandaScore) finished before Valve's ${newest} release\n`);
console.log('| Event | Pacific dates | Teams found | Last stage | Holds the final | Last release with none | Consecutive, 6 weeks | One between, 10 weeks |');
console.log('| :- | :- | -: | -: | :- | :- | :- | :- |');
for (const s of series) {
  const eventMatches = (r, pred = () => true) => r.teams
    .filter((t) => s.teams.has(t.name))
    .flatMap((t) => t.matches.filter((m) => s.teams.has(m.opponent) && m.date >= s.start && m.date <= s.end && pred(m)));
  const found = new Set(releases.at(-1).teams.filter((t) => s.teams.has(t.name)).map((t) => t.name)).size;
  const later = releases.findIndex((r) => eventMatches(r, (m) => m.date === s.end).length > 0);
  let earlier = -1;
  for (let i = later - 1; i >= 0; i--) if (eventMatches(releases[i]).length === 0) { earlier = i; break; }
  const gap = later > 0 && earlier >= 0 ? days(releases[earlier].date, releases[later].date) : undefined;
  const consecutive = earlier >= 0 && earlier === later - 1 && gap <= 42;
  const oneBetween = earlier >= 0 && later - earlier <= 2 && gap <= 70;
  kept.consecutive += consecutive;
  kept.oneBetween += oneBetween;
  const pair = earlier >= 0 ? `${releases[earlier].date} -> ${releases[later].date} (${gap} days)` : '-';
  console.log(`| ${s.name} | ${s.start} to ${s.end} | ${found} of ${s.teams.size} | ${s.lastStage} | ${later >= 0 ? releases[later].date : 'none'} |` +
    ` ${earlier >= 0 ? releases[earlier].date : 'none'} | ${consecutive ? 'kept' : 'no recap'} | ${oneBetween ? `kept, ${pair}` : 'no recap'} |`);
}
console.log(`\nKept: consecutive releases ${kept.consecutive} of ${series.length}; one release between, 10 weeks ${kept.oneBetween} of ${series.length}`);
