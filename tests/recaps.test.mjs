import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare } from '../app/domains/recaps/index.ts';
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
  assert.deepEqual(inspect(html), []);
  for (const bad of [html.replace('Reveal', 'FURIA'), html.replace('<details ', '<details open '), html + 'Spirit', '<meta property="og:title" content="FURIA">' + html, html + '<a href="/details/2026_06_01/0005--furia">Source</a>']) assert.ok(inspect(bad).length);
});
