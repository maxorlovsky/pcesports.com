// Compares an event's participants between two Valve Regional Standings snapshots, from a local clone of
// https://github.com/ValveSoftware/counter-strike_regional_standings:
//   node compare.mjs --repo <clone> [--event cologne-2026.json] [--all]
// Each release (its standings file and its roster pages) is read at the newest commit that touched it, and the output
// names that commit, its first (release) commit and any change in between: Valve replaced the 2026-09-07 release a day
// after publishing it. Dates in Valve's files are Pacific (America/Los_Angeles) dates. Prints Markdown.
// Valve's model leaves out the matches of events not finished at release time (`filterInProgressEvents` in
// `model/data_loader.js`); they appear in a later release. So what two releases differ by is the set of matches Valve
// added between them, compared roster by roster, never a date range.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/** Valve's own rule (`model/team.js`, TEAM_OVERLAP_TO_SHARE_ROSTER): a roster that keeps 3 players is the same team. */
const SHARED_PLAYERS = 3;
/** The report's cutoff for a recap with Valve's figures (once cleared): a participant in the top 8 of either release. */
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

/**
 * The items of `later` that `earlier` doesn't hold, as a multiset: by date, opponent and result first, then by date and
 * result alone, because Valve shows an opponent under its latest name and a renamed opponent would otherwise look new.
 */
function added(later, earlier, exact, loose) {
  const pool = new Map();
  for (const x of earlier) pool.set(exact(x), [...(pool.get(exact(x)) ?? []), x]);
  const rest = later.filter((x) => !pool.get(exact(x))?.pop());
  const loosePool = new Map();
  for (const x of [...pool.values()].flat()) loosePool.set(loose(x), (loosePool.get(loose(x)) ?? 0) + 1);
  return rest.filter((x) => !(loosePool.get(loose(x)) > 0 && loosePool.set(loose(x), loosePool.get(loose(x)) - 1)));
}
const newMatches = (later, earlier) => added(later, earlier, (m) => `${m.date}|${m.opponent.toLowerCase()}|${m.result}`, (m) => `${m.date}|${m.result}`);
const newPrizes = (later, earlier) => added(later, earlier, (x) => `${x.date}|${x.prize}`, (x) => `${x.date}|${x.prize}`);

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

/** A roster's row in another release: Valve's 3-shared-players rule; the most shared wins, a tie is ambiguous. */
function findRow(before, team) {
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
const next = event.snapshots.next ? loadSnapshot(event.snapshots.next) : undefined;
const inEvent = (d) => d >= event.start && d <= event.end;
const vrsNames = new Set(event.participants.map((p) => key(p.vrs)));
const isEventMatch = (m) => inEvent(m.date) && vrsNames.has(key(m.opponent));
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const span = (list) => (list.length ? `${list.length} (${list.map((m) => m.date).sort()[0]} to ${list.map((m) => m.date).sort().at(-1)})` : '0');

// One earlier row should continue as one later row. When a lineup splits, two later rows claim the same earlier one.
const earlierOf = new Map(after.teams.map((t) => [t, findRow(before, t)]));
const claims = new Map();
for (const [t, e] of earlierOf) if (e.team) claims.set(e.team, [...(claims.get(e.team) ?? []), t]);
const splitOf = (t) => (claims.get(earlierOf.get(t).team) ?? []).filter((x) => x !== t);
/** Matches the next release holds, dated up to the later release's date, that the later release left out. */
const heldBack = (team) => {
  const n = next && findRow(next, team);
  return n?.team ? newMatches(n.team.matches, team.matches).filter((m) => m.date <= after.date) : [];
};

// Every release in Valve's repository, to tell whether the two compared are consecutive.
const releases = git('ls-tree', '-r', '--name-only', 'HEAD', posix.dirname(posix.dirname(event.snapshots.after)))
  .split('\n').map((f) => f.match(/\/standings_global_(\d{4})_(\d{2})_(\d{2})\.md$/)).filter(Boolean).map((m) => m.slice(1).join('-'));
const between = [...new Set(releases)].filter((d) => d > before.date && d < after.date);

console.log(`# ${event.event}: Valve global standings ${before.date} -> ${after.date}\n`);
for (const s of [before, after, next].filter(Boolean)) {
  console.log(`- \`${s.path}\` and its roster pages: read at ${s.read.slice(0, 8)}, released in commit ${s.release.slice(0, 8)} on ${s.released}` +
    `${s.laterChanges.length ? ` and **changed after release** (${s.laterChanges.join(', ')})` : ', unchanged since'}; ${s.teams.length} ranked rosters, newest match ${s.cutoff}` +
    `${s.credit ? ', credits HLTV.org' : ''}`);
}
console.log(`- Event: ${event.start} to ${event.end} (Pacific dates). Participants: ${event.sources.participants}\n`);

const results = event.participants.map((p) => {
  const named = after.teams.filter((t) => key(t.name) === key(p.vrs));
  const played = named.filter((t) => t.matches.some(isEventMatch));
  const r = { p, notes: [] };
  if (named.length === 0) return { ...r, problem: `no row named "${p.vrs}" on ${after.date}` };
  if (played.length !== 1) return { ...r, problem: `${played.length} rows named "${p.vrs}" on ${after.date} played other participants in the event's dates` };
  const now = played[0];
  const earlier = earlierOf.get(now);
  r.now = now;
  r.heldBack = heldBack(now);
  const eventRosters = [...new Set(now.matches.filter(isEventMatch).map((m) => m.roster))];
  if (eventRosters.length > 1) r.notes.push(`${eventRosters.length} lineups in its event matches`);
  if (earlier.problem) return { ...r, problem: earlier.problem, eventMatches: now.matches.filter(isEventMatch) };
  r.then = earlier.team;
  // A split earlier row belongs to no single later row: nothing is compared with it (no earlier rank, points or
  // matches), and the participant shows its later release's figures only.
  r.split = splitOf(now);
  const fresh = newMatches(now.matches, r.split.length ? [] : r.then.matches);
  r.eventMatches = fresh.filter(isEventMatch);
  r.eventMatchesBefore = r.then.matches.filter(isEventMatch);
  r.otherMatches = fresh.filter((m) => !isEventMatch(m));
  const prizes = newPrizes(now.prizes, r.split.length ? [] : r.then.prizes);
  // Valve dates a prize at the last match of the HLTV event it came from (Cologne's Stage 2 on 9 June, Stage 3 and the
  // playoffs on 21 June), so sum every prize dated inside the event's dates.
  r.prizeInEvent = prizes.filter((x) => inEvent(x.date)).reduce((sum, x) => sum + x.prize, 0);
  r.otherPrizes = prizes.filter((x) => !inEvent(x.date));
  if (r.split.length) {
    r.notes.push(`split: "${r.then.name}" of ${before.date} also continues as ${r.split.map((t) => `"${t.name}" #${t.rank}`).join(', ')}; nothing compared`);
    r.notable = now.rank <= NOTABLE_TOP;
    return r;
  }
  if (key(r.then.name) !== key(now.name)) r.notes.push(`renamed: "${r.then.name}" on ${before.date}`);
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
const inBefore = ok.reduce((n, r) => n + r.eventMatchesBefore.length, 0);
const eventHeldBack = results.reduce((n, r) => n + (r.heldBack ?? []).filter(isEventMatch).length, 0);
const gap = days(before.date, after.date);
// Only a paid roster can be checked this way: a $0 prize matches an empty prize table. Valve's table lists a roster's
// top ten winnings of the past six months, so a small prize can be missing from it.
const paid = ok.filter((r) => r.p.prize > 0);
const prizeOff = paid.filter((r) => r.prizeInEvent !== r.p.prize);

console.log('## Eligibility checks\n');
console.log(`- Each release's newest match is on or before its date: ${[before, after].every((s) => s.cutoff <= s.date) ? 'yes' : 'NO'}`);
console.log(`- At most one release between them, at most 10 weeks apart (${gap} days${between.length ? `; in between: ${between.join(', ')}` : ''}): ${between.length <= 1 && gap <= 70 ? 'yes' : 'NO'}`);
console.log(`- The earlier release holds none of the event's matches: ${inBefore === 0 ? 'yes' : `NO (${inBefore})`}`);
console.log(`- The later release adds a participant's match dated on the event's last day (${event.end}): ${finalDay ? 'yes' : 'NO'}`);
if (next) console.log(`- No event match is held back to the ${next.date} release: ${eventHeldBack === 0 ? 'yes' : `NO (${eventHeldBack})`}`);
console.log(`- Added prize dated in the event's dates equals the organiser's figure: ${paid.length - prizeOff.length} of ${paid.length} rosters with a prize` +
  ` (${ok.length - paid.length} without one aren't checked)` +
  `${prizeOff.length ? ` (differs: ${prizeOff.map((r) => `${r.p.esl} ${r.prizeInEvent} vs ${r.p.prize}`).join('; ')})` : ''}`);
console.log(`- Participants matched in both releases: ${ok.length} of ${results.length}\n`);

console.log('## Participants (by rank on the later release)\n');
console.log(`Event matches and other matches are the ones the ${after.date} release adds to the roster's ${before.date} list.` +
  `${next ? ` Held back: matches dated up to ${after.date} that only the ${next.date} release holds (events still running at release).` : ''}\n`);
console.log(`| Team (organiser) | VRS name | Global rank | Points | Change | Event matches | Other matches added |${next ? ' Held back |' : ''} Notes |`);
console.log(`| :- | :- | -: | -: | -: | -: | :- |${next ? ' :- |' : ''} :- |`);
for (const r of ok) {
  const d = r.now.points - r.then.points;
  const other = span(r.otherMatches) + r.otherPrizes.map((x) => `, prize $${x.prize} dated ${x.date}`).join('');
  const notes = [r.notable ? `notable (top ${NOTABLE_TOP})` : '', ...r.notes].filter(Boolean).join('; ');
  const [rank, points, change] = r.split.length
    ? [`#${r.now.rank}`, `${r.now.points}`, '-']
    : [`#${r.then.rank} -> #${r.now.rank}`, `${r.then.points} -> ${r.now.points}`, `${d > 0 ? '+' : ''}${d}`];
  console.log(`| ${r.p.esl} | ${r.now.name} | ${rank} | ${points} | ${change} | ${r.eventMatches.length} | ${r.split.length ? '-' : other} |${next ? ` ${span(r.heldBack)} |` : ''} ${notes} |`);
}
for (const r of results.filter((x) => x.problem)) console.log(`| ${r.p.esl} | ${r.p.vrs} | - | - | - | ${r.eventMatches?.length ?? '-'} | - |${next ? ' - |' : ''} not matched: ${r.problem} |`);

if (args.all) {
  // Every ranked roster of the later release, to see how often names and lineups change between two releases.
  const tally = { same: 0, renamed: [], split: [], changed: 0, none: 0, ambiguous: 0, idle: [], late: [], held: [] };
  // Late and held-back matches are counted on clean pairs only: same name, all five players, no split, and a name no
  // other row of either release holds. A renamed, split or same-named row can take over another row's history, which
  // would look like added matches.
  const nameCount = (s) => s.teams.reduce((m, t) => m.set(key(t.name), (m.get(key(t.name)) ?? 0) + 1), new Map());
  const counts = [before, after, next].filter(Boolean).map(nameCount);
  const clean = (row, team) => row.team && row.shared === 5 && key(row.team.name) === key(team.name) &&
    counts.every((c) => (c.get(key(team.name)) ?? 0) <= 1);
  for (const team of after.teams) {
    const e = earlierOf.get(team);
    if (next && clean(findRow(next, team), team)) tally.held.push(...heldBack(team).filter((m) => m.date < after.date).map((m) => ({ ...m, team: team.name })));
    if (e.problem) { e.problem.startsWith('no row') ? tally.none++ : tally.ambiguous++; continue; }
    const fresh = newMatches(team.matches, e.team.matches);
    if (clean(e, team) && !splitOf(team).length) tally.late.push(...fresh.filter((m) => m.date < before.date).map((m) => ({ ...m, team: team.name })));
    if (fresh.length === 0) tally.idle.push(team.points - e.team.points);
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
  // A match between two clean rosters shows on both their pages: count it once, by date and the pair of names.
  const distinct = (list) => [...new Map(list.map((m) => [`${m.date}|${[key(m.team), key(m.opponent)].sort().join('|')}`, m])).values()];
  console.log(`- Matches the ${after.date} release adds, dated before ${before.date} (left out of that release), on clean pairs: ${span(distinct(tally.late))}`);
  if (next) console.log(`- Matches dated before ${after.date} that only the ${next.date} release holds, on clean pairs: ${span(distinct(tally.held))}`);
  const moved = tally.idle.filter((d) => d !== 0).map(Math.abs).sort((a, b) => a - b);
  const median = moved.length % 2 ? moved[(moved.length - 1) / 2] : (moved[moved.length / 2 - 1] + moved[moved.length / 2]) / 2;
  console.log(`- Matched rosters the ${after.date} release adds no match to: ${tally.idle.length}; their points still changed for ${moved.length}` +
    `${moved.length ? ` (by ${moved[0]} to ${moved.at(-1)}, median ${median})` : ''}`);
}
