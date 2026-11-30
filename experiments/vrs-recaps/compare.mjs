// Compares an event's participants between two Valve Regional Standings snapshots, from a local clone of
// https://github.com/ValveSoftware/counter-strike_regional_standings:
//   node compare.mjs --repo <clone> [--event cologne-2026.json] [--all]
// Each release (its standings file and its roster pages) is read at the newest commit that touched it, and the output
// names that commit, its first (release) commit and any change in between: Valve replaced the 2026-09-07 release a day
// after publishing it. Dates in Valve's files are Pacific (America/Los_Angeles) dates. Prints Markdown.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/** Valve's own rule (`model/team.js`, TEAM_OVERLAP_TO_SHARE_ROSTER): a roster that keeps 3 players is the same team. */
const SHARED_PLAYERS = 3;
/** The recap's notable-team rule this report recommends: a participant in the global top 8 of either snapshot. */
const NOTABLE_TOP = 8;

const { values: args } = parseArgs({
  options: {
    repo: { type: 'string' },
    event: { type: 'string', default: join(dirname(fileURLToPath(import.meta.url)), 'cologne-2026.json') },
    all: { type: 'boolean', default: false },
  },
});
if (!args.repo) {
  console.error('Usage: node compare.mjs --repo <clone of counter-strike_regional_standings> [--event <file>] [--all]');
  process.exit(2);
}

const git = (...a) => execFileSync('git', ['-C', args.repo, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 });

/** Reads many files at one commit with a single `git cat-file --batch`. */
function readFiles(commit, paths) {
  const out = execFileSync('git', ['-C', args.repo, 'cat-file', '--batch'], {
    input: paths.map((p) => `${commit}:${p}`).join('\n') + '\n',
    maxBuffer: 1 << 28,
  });
  const files = new Map();
  let at = 0;
  for (const path of paths) {
    const eol = out.indexOf(10, at);
    const header = out.subarray(at, eol).toString();
    if (header.endsWith('missing')) throw new Error(`${path} is missing at ${commit}`);
    const size = Number(header.split(' ')[2]);
    files.set(path, out.subarray(eol + 1, eol + 1 + size).toString('utf8'));
    at = eol + 1 + size + 1;
  }
  return files;
}

/** Table rows of a Markdown file, as trimmed cells. */
const rows = (md) => md.split('\n').filter((l) => l.startsWith('|')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
const key = (name) => name.toLowerCase();
const shared = (a, b) => a.filter((p) => b.some((q) => key(q) === key(p)));

function loadSnapshot(path) {
  const date = path.match(/(\d{4})_(\d{2})_(\d{2})/).slice(1).join('-');
  const pagesDir = posix.join(posix.dirname(path), 'details', date.replaceAll('-', '_'));
  const commits = git('log', '--format=%H %ad', '--date=short', '--', path, pagesDir).trim().split('\n').filter(Boolean);
  if (commits.length === 0) throw new Error(`${path} is not in the repository`);
  const [release, released] = commits.at(-1).split(' ');
  const [read] = commits[0].split(' ');
  const laterChanges = commits.slice(0, -1).map((c) => c.split(' ')[1]);
  const standings = readFiles(read, [path]).get(path);
  const teams = rows(standings)
    .filter((c) => /^\d+$/.test(c[0]))
    .map((c) => ({
      rank: Number(c[0]),
      points: Number(c[1]),
      name: c[2],
      roster: c[3].split(',').map((p) => p.trim()).filter(Boolean),
      details: posix.join(posix.dirname(path), c[4].match(/\(([^)]+)\)/)[1]),
    }));
  const pages = readFiles(read, teams.map((t) => t.details));
  for (const team of teams) {
    const cells = rows(pages.get(team.details));
    team.matches = cells
      .filter((c) => /^\d+$/.test(c[0]) && /^\d{4}-\d{2}-\d{2}$/.test(c[2]))
      .map((c) => ({ date: c[2], opponent: c[3], result: c[4], roster: c.at(-1) }));
    team.prizes = cells.filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c[0]) && c[2].startsWith('$')).map((c) => ({ date: c[0], prize: Number(c[2].replace(/[$,]/g, '')) }));
  }
  const cutoff = teams.flatMap((t) => t.matches.map((m) => m.date)).sort().at(-1);
  const credit = standings.includes('Event data for Regional Standings provided by HLTV.org');
  return { path, date, read, release, released, laterChanges, teams, cutoff, credit };
}

/** The earlier row of a roster: Valve's 3-shared-players rule; the most shared wins, a tie is ambiguous. */
function findEarlier(before, team) {
  const candidates = before.teams
    .map((t) => ({ team: t, shared: shared(team.roster, t.roster).length }))
    .filter((c) => c.shared >= SHARED_PLAYERS)
    .sort((a, b) => b.shared - a.shared || a.team.rank - b.team.rank);
  if (candidates.length === 0) return { problem: `no row on ${before.date} shares ${SHARED_PLAYERS} players` };
  if (candidates.length > 1 && candidates[0].shared === candidates[1].shared) {
    return { problem: `${candidates.length} rows on ${before.date} share ${candidates[0].shared} players: ${candidates.map((c) => c.team.name).join(', ')}` };
  }
  return { team: candidates[0].team, shared: candidates[0].shared };
}

const event = JSON.parse(readFileSync(args.event, 'utf8'));
const before = loadSnapshot(event.snapshots.before);
const after = loadSnapshot(event.snapshots.after);
const inEvent = (d) => d >= event.start && d <= event.end;
const inWindow = (d) => d > before.cutoff && d <= after.cutoff;
const vrsNames = new Set(event.participants.map((p) => key(p.vrs)));
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// One earlier row should continue as one later row. When a lineup splits, two later rows claim the same earlier one.
const earlierOf = new Map(after.teams.map((t) => [t, findEarlier(before, t)]));
const claims = new Map();
for (const [t, e] of earlierOf) if (e.team) claims.set(e.team, [...(claims.get(e.team) ?? []), t]);
const splitOf = (t) => (claims.get(earlierOf.get(t).team) ?? []).filter((x) => x !== t);

console.log(`# ${event.event}: Valve global standings ${before.date} -> ${after.date}\n`);
for (const s of [before, after]) {
  console.log(`- \`${s.path}\` and its roster pages: read at ${s.read.slice(0, 8)}, released in commit ${s.release.slice(0, 8)} on ${s.released}` +
    `${s.laterChanges.length ? ` and **changed after release** (${s.laterChanges.join(', ')})` : ', unchanged since'}; ${s.teams.length} ranked rosters, newest match ${s.cutoff}` +
    `${s.credit ? ', credits HLTV.org' : ''}`);
}

const results = event.participants.map((p) => {
  const named = after.teams.filter((t) => key(t.name) === key(p.vrs));
  const played = named.filter((t) => t.matches.some((m) => inEvent(m.date) && vrsNames.has(key(m.opponent))));
  const r = { p, notes: [] };
  if (named.length === 0) return { ...r, problem: `no row named "${p.vrs}" on ${after.date}` };
  if (played.length !== 1) return { ...r, problem: `${played.length} rows named "${p.vrs}" on ${after.date} played other participants in the event's dates` };
  const now = played[0];
  const earlier = earlierOf.get(now);
  r.now = now;
  r.eventMatches = now.matches.filter((m) => inEvent(m.date) && vrsNames.has(key(m.opponent)));
  r.otherMatches = now.matches.filter((m) => inWindow(m.date) && !r.eventMatches.includes(m));
  // Valve dates a prize at the end of the stage that paid it (a Major's Stage 2 on its own last day), so sum the event's dates.
  r.prizeInEvent = now.prizes.filter((x) => inEvent(x.date)).reduce((sum, x) => sum + x.prize, 0);
  r.otherPrizes = now.prizes.filter((x) => inWindow(x.date) && !inEvent(x.date));
  const eventRosters = [...new Set(r.eventMatches.map((m) => m.roster))];
  if (eventRosters.length > 1) r.notes.push(`${eventRosters.length} lineups in its event matches`);
  if (earlier.problem) return { ...r, problem: earlier.problem };
  r.then = earlier.team;
  if (key(r.then.name) !== key(now.name)) r.notes.push(`renamed: "${r.then.name}" on ${before.date}`);
  const split = splitOf(now);
  if (split.length) r.notes.push(`split: "${r.then.name}" of ${before.date} also continues as ${split.map((t) => `"${t.name}" #${t.rank}`).join(', ')}`);
  if (earlier.shared < 5 || now.roster.length < 5 || r.then.roster.length < 5) {
    const out = r.then.roster.filter((x) => !shared([x], now.roster).length);
    const inn = now.roster.filter((x) => !shared([x], r.then.roster).length);
    r.notes.push(`roster changed (${earlier.shared} kept${out.length ? `; out ${out.join(', ')}` : ''}${inn.length ? `; in ${inn.join(', ')}` : ''})`);
  }
  r.notable = r.then.rank <= NOTABLE_TOP || now.rank <= NOTABLE_TOP;
  return r;
});

const ok = results.filter((r) => !r.problem).sort((a, b) => a.now.rank - b.now.rank);
const finalDay = ok.some((r) => r.eventMatches.some((m) => m.date === event.end));
const spanDays = days(before.cutoff, after.cutoff);

console.log(`- Event: ${event.start} to ${event.end}. Participants: ${event.sources.participants}`);
console.log(`- Matches the difference covers: after ${before.cutoff} up to ${after.cutoff} (${spanDays} days)\n`);
console.log('## Eligibility checks\n');
console.log(`- Earlier snapshot ends before the event starts (${before.cutoff} < ${event.start}): ${before.cutoff < event.start ? 'yes' : 'NO'}`);
console.log(`- Later snapshot includes the event's last day (${after.cutoff} >= ${event.end}): ${after.cutoff >= event.end ? 'yes' : 'NO'}`);
console.log(`- A participant's match is dated on the last day (${event.end}): ${finalDay ? 'yes' : 'NO'}`);
// Only a paid roster can be checked this way: a $0 prize matches an empty prize table. Valve's table lists a roster's
// top ten winnings of the past six months, so a small prize can be missing from it.
const paid = ok.filter((r) => r.p.prize > 0);
const prizeOff = paid.filter((r) => r.prizeInEvent !== r.p.prize);
console.log(`- Each release's newest match is on or before its date: ${[before, after].every((s) => s.cutoff <= s.date) ? 'yes' : 'NO'}`);
console.log(`- Prize dated in the event's dates equals the organiser's figure: ${paid.length - prizeOff.length} of ${paid.length} rosters with a prize` +
  ` (${ok.length - paid.length} without one aren't checked)` +
  `${prizeOff.length ? ` (differs: ${prizeOff.map((r) => `${r.p.esl} ${r.prizeInEvent} vs ${r.p.prize}`).join('; ')})` : ''}`);
console.log(`- Snapshots no more than 6 weeks apart in data (${spanDays} days): ${spanDays <= 42 ? 'yes' : 'NO'}`);
console.log(`- Participants matched in both snapshots: ${ok.length} of ${results.length}\n`);

console.log('## Participants (by rank on the later snapshot)\n');
console.log(`| Team (organiser) | VRS name | Global rank | Points | Change | Event matches | Other matches in the window | Notes |`);
console.log('| :- | :- | -: | -: | -: | -: | :- | :- |');
for (const r of ok) {
  const d = r.now.points - r.then.points;
  const other = (r.otherMatches.length ? `${r.otherMatches.length} (${r.otherMatches.at(-1).date} to ${r.otherMatches[0].date})` : '0') +
    r.otherPrizes.map((x) => `, prize $${x.prize} dated ${x.date}`).join('');
  const notes = [r.notable ? `notable (top ${NOTABLE_TOP})` : '', ...r.notes].filter(Boolean).join('; ');
  console.log(`| ${r.p.esl} | ${r.now.name} | #${r.then.rank} -> #${r.now.rank} | ${r.then.points} -> ${r.now.points} | ${d > 0 ? '+' : ''}${d} | ${r.eventMatches.length} | ${other} | ${notes} |`);
}
for (const r of results.filter((x) => x.problem)) console.log(`| ${r.p.esl} | ${r.p.vrs} | - | - | - | ${r.eventMatches?.length ?? '-'} | - | not matched: ${r.problem} |`);

if (args.all) {
  // Every ranked roster of the later snapshot, to see how often names and lineups change between two releases.
  const tally = { same: 0, renamed: [], split: [], changed: 0, none: 0, ambiguous: 0, idle: [] };
  for (const team of after.teams) {
    const e = earlierOf.get(team);
    if (e.problem) { e.problem.startsWith('no row') ? tally.none++ : tally.ambiguous++; continue; }
    if (!team.matches.some((m) => inWindow(m.date))) tally.idle.push(team.points - e.team.points);
    if (splitOf(team).length) tally.split.push(`${e.team.name} -> ${team.name} (${e.shared} shared)`);
    else if (key(e.team.name) !== key(team.name)) tally.renamed.push(`${e.team.name} -> ${team.name}`);
    else if (e.shared < 5) tally.changed++;
    else tally.same++;
  }
  console.log(`\n## Every roster on ${after.date} (${after.teams.length})\n`);
  console.log(`- Same name and five players: ${tally.same}`);
  console.log(`- Same name, 3 or 4 players kept: ${tally.changed}`);
  console.log(`- Renamed (3 or more players kept, no other row continues it): ${tally.renamed.length}${tally.renamed.length ? `: ${tally.renamed.join('; ')}` : ''}`);
  console.log(`- Split (two later rows continue one earlier row): ${tally.split.length}${tally.split.length ? `: ${tally.split.join('; ')}` : ''}`);
  const names = new Map();
  for (const t of after.teams) names.set(key(t.name), [...(names.get(key(t.name)) ?? []), t]);
  const twins = [...names.values()].filter((l) => l.length > 1);
  console.log(`- Names held by more than one row: ${twins.length}${twins.length ? `: ${twins.map((l) => `"${l[0].name}" ${l.map((t) => `#${t.rank}`).join(' and ')}`).join('; ')}` : ''}`);
  console.log(`- No row on ${before.date} with 3 shared players (new or newly ranked): ${tally.none}`);
  console.log(`- Several equally close rows on ${before.date}: ${tally.ambiguous}`);
  const moved = tally.idle.filter((d) => d !== 0).map(Math.abs).sort((a, b) => a - b);
  console.log(`- Matched rosters with no match in the window: ${tally.idle.length}; their points still changed for ${moved.length}` +
    `${moved.length ? ` (by ${moved[0]} to ${moved.at(-1)}, median ${moved[Math.floor(moved.length / 2)]})` : ''}`);
}
