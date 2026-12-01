import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assess, compare } from '../app/domains/recaps/index.ts';
import { revealProblems } from '../tools/check-build.mjs';

const event = { id: 10488, name: 'Cologne Major', start: '2026-06-02', end: '2026-06-21', lastStage: 8, teams: ['FURIA', 'Spirit'] };
const row = { name: 'FURIA', players: ['a', 'b', 'c', 'd', 'e'], rank: 11, points: 1716, path: 'earlier', matches: [] };
const earlier = { date: '2026-06-01', valid: true, modified: 0, commit: 'one', teams: [row] };
const final = { ...row, rank: 5, points: 1797, path: 'later', matches: [{ date: event.end, opponent: 'spirit' }] };
const later = { ...earlier, date: '2026-07-06', commit: 'two', teams: [final] };
const now = new Date('2026-07-13');

test('cutoff, releases, settling and publication delay', () => {
  const run = (options, releases = [earlier, later], at = now) => compare({ ...event, ...options }, releases, at);
  assert.equal(run({}).rows[0].movement, '#11 -> #5, +81 points');
  assert.equal(run({ lastStage: 11 }), null);
  assert.equal(run({}, [{ ...earlier, date: '2026-01-01' }, later]), null);
  assert.equal(run({}, [earlier, { ...later, valid: false }]), null);
  assert.equal(run({}, [earlier, later], new Date('2026-07-12')), null);
  assert.equal(run({}, [earlier, { ...later, modified: now.getTime() - 86400000 }]), null);
  const reason = (releases, at = now) => assess(event, releases, at);
  assert.equal(assess({ ...event, lastStage: 11 }, [earlier, later], now), 'ineligible');
  assert.equal(reason([]), 'missing');
  assert.equal(reason([earlier]), 'waiting');
  assert.equal(reason([earlier], new Date('2026-10-01')), 'missing');
  assert.equal(reason([earlier, { ...later, teams: [] }]), 'waiting');
  assert.equal(reason([earlier, later], new Date('2026-07-12')), 'delayed');
  assert.equal(reason([earlier, { ...later, modified: now.getTime() }]), 'delayed');
  assert.equal(reason([earlier, { ...later, teams: [final, final] }]), 'unresolved');
  const low = { ...final, rank: 20 };
  const opponent = { ...low, name: 'Spirit', rank: 21, matches: [{ date: event.end, opponent: 'furia' }] };
  assert.equal(reason([earlier, { ...later, teams: [low, opponent] }]), 'outside');
  const partial = { ...later, date: '2026-06-12', teams: [{ ...final, matches: [{ date: event.start, opponent: 'spirit' }] }] };
  assert.ok(run({}, [earlier, partial, later]));
  assert.equal(run({}, [earlier, partial, { ...partial, date: '2026-06-19' }, later]), null);
});

test('ambiguous later rows require an alias, split predecessors never supply a delta', () => {
  const other = { ...final, rank: 21, players: ['f', 'g', 'h'] };
  const duplicated = { ...later, teams: [final, other] };
  assert.equal(compare(event, [earlier, duplicated], now), null);
  assert.equal(compare(event, [earlier, duplicated], now, { FURIA: { name: 'FURIA', player: 'b' } }).rows.length, 1);
  const split = { ...later, teams: [final, { ...final, name: 'Other' }] };
  assert.equal(compare(event, [earlier, split], now).rows[0].movement, '#5, 1797 points');
});

test('a recap hides names in its summary, metadata, surrounding text and links', () => {
  const recap = compare(event, [earlier, later], now);
  const html = '<details class="recap-disclosure" data-nosnippet><summary>Reveal</summary>FURIA</details>';
  const inspect = (page) => revealProblems(page, [], undefined, recap);
  assert.deepEqual(inspect('<meta name="theme-color" content="#123456">' + html), []);
  for (const bad of [html.replace('Reveal', 'FURIA'), html.replace('Reveal', '#11 -&gt; #5'), '<meta content="+81 points">' + html, html.replace('<details ', '<details open '), html + 'Spirit', '<meta property="og:title" content="FURIA">' + html, html + '<a href="/details/2026_06_01/0005--furia">Source</a>']) assert.ok(inspect(bad).length);
});

test('only a top-eight participant on either date qualifies, ordered by later rank and capped at ten', () => {
  const names = Array.from({ length: 13 }, (_, i) => `Team ${i + 1}`);
  const before = names.map((name, i) => ({ ...row, name, rank: i + 1, players: ['a', 'b', 'c'].map((p) => p + i) }));
  // Teams 4..11 take ranks 1..8. Teams 1..3 drop to 9..11 and 12..13 never reach the top eight.
  const after = before.map((team, i) => ({ ...team, rank: i < 3 ? i + 9 : i < 11 ? i - 2 : i + 1, matches: [{ date: event.end, opponent: names[(i + 1) % names.length].toLowerCase() }] }));
  const run = (teams) => compare({ ...event, teams }, [{ ...earlier, teams: before }, { ...later, teams: after }], now).rows.map((r) => r.team);
  assert.deepEqual(run(names), [...names.slice(3, 11), names[0], names[1]]);
  assert.deepEqual(run(names.slice(7)), names.slice(7, 11));
});

test('two shared players or equally close predecessors do not establish movement', () => {
  const run = (teams) => compare(event, [{ ...earlier, teams }, later], now).rows[0];
  for (const teams of [[{ ...row, players: ['a', 'b', 'z'] }], [row, { ...row, rank: 2 }]]) {
    assert.equal(run(teams).before, null);
    assert.equal(run(teams).movement, '#5, 1797 points');
  }
});

test('a Valve alias in the recap preview is a spoiler', () => {
  const recap = { event: { name: 'Cologne Major', teams: ['Team Falcons'] } };
  const html = '<details class="recap-disclosure"><summary>Results</summary>Team Falcons</details>';
  assert.match(revealProblems('<meta content="Falcons">' + html, [], undefined, recap).join(), /Falcons/);
});

test("a participant's qualifying game can be recorded under its opponent's Valve alias", () => {
  const bounty = { ...event, teams: ['FURIA', 'DENDELE CS'] };
  const rows = [{ ...final, matches: [{ date: bounty.end, opponent: 'dendele' }] }];
  assert.equal(compare(bounty, [earlier, { ...later, teams: rows }], now).rows[0].team, 'FURIA');
});
