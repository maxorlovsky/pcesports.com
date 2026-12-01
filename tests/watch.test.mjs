// The watch domain's rules: the team ratings, the rating and its labels, the order, and that neither the list nor
// what the page reads holds a result.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { KEEP_DAYS, MATCHES_DATA, toMatch } from '../app/domains/matches/index.ts';
import { VODS_DATA } from '../app/domains/vods/index.ts';
import {
  ART_DIR, ART_REGISTRY, LABELS, LIST_DAYS, RESULTS_DAYS, WATCHED_LIMIT, bannerOf, closeness, crestOf, dayRange, eventSections, initialsOf, eventPoints, labelOf, mergeResults, rate, recentEntries, replay, stagePoints,
  markWatched, parseWatched, toResult, watchEntries, watchedCount, SAVED_LIMIT, markSaved, parseSaved, savedCards, savedOf,
} from '../app/domains/watch/index.ts';
import { WATCH_DATA, replayLinks, shownEntries } from '../app/domains/watch/server/index.ts';
import { rawMatch } from './fixtures/cs2.mjs';

const DAY = 24 * 3600e3;
const START = '2026-11-02T02:00:00Z';
const at = (days) => new Date(Date.parse(START) + days * DAY).toISOString();
const NAVI = 3216;
const FALCONS = 3212;
const SCALE = { median: 1500, top: 1600 };

test('a result is a finished, played tier s or a series between two teams; a later read of it replaces it', () => {
  assert.deepEqual(toResult(rawMatch({ id: 1, start: START })), { id: 1, at: START, tournamentId: 100, teams: [NAVI, FALCONS], winnerId: NAVI, bestOf: 3 });
  assert.equal(toResult(rawMatch({ id: 2, start: START, status: 'running' })), null);
  assert.equal(toResult(rawMatch({ id: 3, start: START, tier: 'b' })), null);
  assert.equal(toResult({ ...rawMatch({ id: 4, start: START }), forfeit: true }), null);
  // Any league counts: the ratings see every tier s and a match, not only the site's
  assert.equal(toResult(rawMatch({ id: 5, start: START, league: 'Esports World Cup' }))?.id, 5);

  const now = new Date(at(1));
  const old = toResult(rawMatch({ id: 6, start: at(-RESULTS_DAYS - 1) }));
  const first = toResult(rawMatch({ id: 7, start: START }));
  const corrected = rawMatch({ id: 7, start: START, teams: ['falcons', 'navi'] });
  const earlier = rawMatch({ id: 8, start: at(-1) });
  assert.deepEqual(mergeResults([old, first], [corrected, earlier], now), [toResult(earlier), toResult(corrected)]);
  // A match read again that is no result now leaves: a forfeit, a tier dropped to b
  const forfeit = toResult(rawMatch({ id: 9, start: START }));
  const demoted = toResult(rawMatch({ id: 10, start: START }));
  const read = [{ ...rawMatch({ id: 9, start: START }), forfeit: true }, rawMatch({ id: 10, start: START, tier: 'b' })];
  assert.deepEqual(mergeResults([forfeit, demoted, first], read, now), [first]);
});

test('the replay rates each team before each series, and counts its wins and losses in that tournament', () => {
  const results = [
    toResult(rawMatch({ id: 1, start: at(0) })),
    toResult(rawMatch({ id: 2, start: at(1), teams: ['falcons', 'navi'], tournamentId: 200 })),
    toResult(rawMatch({ id: 3, start: at(2) })),
  ];
  const before = replay(results);
  assert.deepEqual([...before.get(1).ratings.values()], [1500, 1500]);
  const [navi, falcons] = [before.get(2).ratings.get(NAVI), before.get(2).ratings.get(FALCONS)];
  assert.ok(navi > 1500 && falcons < 1500 && Math.abs(navi + falcons - 3000) < 1e-9);
  // Each tournament keeps its own record
  assert.deepEqual(before.get(2).records.get(NAVI), [0, 0]);
  assert.deepEqual(before.get(3).records.get(NAVI), [1, 0]);
  assert.deepEqual(before.get(3).records.get(FALCONS), [0, 1]);
});

test('stakes: what the stage decides, then the event', () => {
  const stage = (name, tournament = 'Playoffs', records) => stagePoints({ name: `${name}: A vs B`, stage: tournament, teams: [{ id: 1 }, { id: 2 }] }, records);
  assert.equal(stage('Grand Final'), 3);
  assert.equal(stage('Semifinal 1'), 2);
  assert.equal(stage('Lower Bracket Final'), 2);
  assert.equal(stage('Quarterfinal 2'), 1);
  assert.equal(stage('Third Place Match'), 0.5);
  assert.equal(stage('Upper Bracket Quarterfinal 1', 'Group A'), 0);
  assert.equal(stage('Lower bracket semifinal 1', 'Group A'), 1);
  assert.equal(stage('Decider Match', 'Group B'), 1);
  assert.equal(stage('Winners match', 'Group B'), 1);
  // Swiss: a team on two wins or two losses plays for advancing or going home
  assert.equal(stage('Round 3', 'Stage 1', new Map([[1, [1, 1]], [2, [1, 1]]])), 0);
  assert.equal(stage('Round 3', 'Stage 1', new Map([[1, [2, 0]], [2, [2, 0]]])), 1);
  assert.equal(stage('Round 4', 'Stage 1', new Map([[1, [1, 2]], [2, [2, 1]]])), 1);

  assert.equal(eventPoints({ league: 'IEM', serie: 'Cologne Major 2026', tier: 's' }), 1);
  assert.equal(eventPoints({ league: 'IEM', serie: 'Beijing 2026', tier: 's' }), 0.5);
  assert.equal(eventPoints({ league: 'PGL Masters', serie: 'Bucharest 2026', tier: 'a' }), 0);
});

test('closeness reads only the maps every series plays, and its strongest signal', () => {
  const maps = (...minutes) => minutes.map((m) => ({ seconds: m * 60 }));
  // A best-of-three: map 3 is never read, so a series that went the distance scores as one that did not
  assert.equal(closeness({ bestOf: 3, maps: maps(40, 45), winnerChance: 0.6 }), 0);
  assert.equal(closeness({ bestOf: 3, maps: maps(40, 45, 90), winnerChance: 0.6 }), 0);
  assert.equal(closeness({ bestOf: 3, maps: maps(52, 45), winnerChance: 0.6 }), 0.5);
  assert.equal(closeness({ bestOf: 3, maps: maps(40, 61), winnerChance: 0.6 }), 1);
  // A best-of-five reads maps 1 to 3
  assert.equal(closeness({ bestOf: 5, maps: maps(40, 40, 65), winnerChance: 0.6 }), 1);
  assert.equal(closeness({ bestOf: 5, maps: maps(40, 40, 40, 70), winnerChance: 0.6 }), 0);
  // An upset counts as much as an overtime, never more: the label can't say which it was
  assert.equal(closeness({ bestOf: 3, maps: maps(40, 40), winnerChance: 0.3 }), 1);
  assert.equal(closeness({ bestOf: 3, maps: maps(70, 40), winnerChance: 0.3 }), 1);
  assert.equal(closeness({ bestOf: 3, maps: maps(40, 40), winnerChance: null }), 0);
  assert.equal(closeness({ bestOf: 1, maps: [{ seconds: null }], winnerChance: 0.5 }), 0);

  assert.deepEqual([3.5, 3.49, 1.75, 1.74].map(labelOf), ['Must watch', 'Worth a watch', 'Worth a watch', 'For fans']);
});

test('a 2-0 and a 2-1 with the same first two maps get the same rating: the label never tells the map count', () => {
  const final = (id, score) => toMatch(rawMatch({ id, start: START, name: 'Grand Final: A vs B', stage: 'Playoffs', score, minutes: [52, 44, 70] }));
  const results = [toResult(rawMatch({ id: 9, start: at(-5) }))];
  const before = replay(results);
  for (const [id, other] of [[2, [2, 1]], [3, [2, 0]]]) {
    assert.deepEqual(rate(final(1, [2, 0]), before.get(1), SCALE), rate(final(id, other), before.get(id), SCALE));
  }
  // Unrated teams: no strength, no upset
  assert.deepEqual(rate(final(1, [2, 0]), undefined, SCALE), { label: 'Must watch', stakes: 3.5 });
  assert.equal(rate({ ...final(4, [2, 0]), status: 'running' }, undefined, SCALE), null);
  assert.equal(rate({ ...final(5, [2, 0]), forfeit: true }, undefined, SCALE), null);
});

test('the list: matches of the last days with a VOD only, by label, then stakes, then newest, with nothing in it but what the page shows', () => {
  const now = new Date(at(3));
  const raws = [
    rawMatch({ id: 1, start: at(0), name: 'Quarterfinal 1: A vs B', stage: 'Playoffs' }),
    rawMatch({ id: 2, start: at(1), name: 'Grand Final: A vs B', stage: 'Playoffs', teams: ['mouz', 'vitality'] }),
    rawMatch({ id: 3, start: at(0.5), name: 'Round 1: A vs B', stage: 'Group Stage', teams: ['parivision', 'navi'] }),
    rawMatch({ id: 4, start: at(0.2), name: 'Semifinal 1: A vs B', stage: 'Playoffs', minutes: [55, 40] }),
    rawMatch({ id: 5, start: at(2), name: 'Semifinal 2: A vs B', stage: 'Playoffs' }),
    rawMatch({ id: 6, start: at(2.5), name: 'Grand Final: A vs B', stage: 'Playoffs', status: 'running' }),
    rawMatch({ id: 7, start: at(3 - LIST_DAYS - 0.1), name: 'Grand Final: A vs B', stage: 'Playoffs' }),
  ];
  const matches = raws.map(toMatch);
  const links = [1, 2, 3, 4, 6, 7].map((matchId) => ({ matchId, videoId: `vod${matchId}`, channelId: 'c' }));
  // Match 7 began before the list's days: it is left out (and out of the ratings, which stay as they were)
  // Highlights go with their match's entry; those of a match with no full VOD (5) put nothing in the list
  const highlights = [2, 5].map((matchId) => ({ matchId, videoId: `hl${matchId}`, channelId: 'h' }));
  const entries = watchEntries(matches, links, raws.filter((raw) => raw.id !== 7).map(toResult).filter(Boolean), now, highlights);
  assert.deepEqual(entries.map((entry) => [entry.matchId, entry.label]), [[2, 'Must watch'], [4, 'Worth a watch'], [1, 'For fans'], [3, 'For fans']]);
  assert.deepEqual(entries[0], {
    matchId: 2, start: at(1), event: 'IEM Beijing 2026', stage: 'Playoffs · Grand Final', teams: ['MOUZ', 'Vitality'], label: 'Must watch', videoId: 'vod2', highlightId: 'hl2',
  });
  assert.ok(entries.slice(1).every((entry) => !('highlightId' in entry)));
  // Highlights change neither the list nor its order
  assert.deepEqual(watchEntries(matches, links, raws.filter((raw) => raw.id !== 7).map(toResult).filter(Boolean), now).map((entry) => entry.matchId), entries.map((entry) => entry.matchId));
  assert.doesNotMatch(JSON.stringify(entries), /score|winner|mapSeconds|stakes|"2-1"/);

  // The page: the last LIST_DAYS only, cut to what it shows
  const shown = recentEntries(entries, new Date(Date.parse(at(0.3)) + LIST_DAYS * DAY));
  assert.deepEqual(shown.map((entry) => entry.videoId), ['vod2', 'vod3']);
  assert.deepEqual(Object.keys(shown[0]).sort(), ['date', 'event', 'highlightId', 'label', 'matchId', 'stage', 'teams', 'videoId']);
  assert.equal(shown[0].highlightId, 'hl2');
  assert.equal(shown[0].date, at(1).slice(0, 10));
  // An entry of older data has no highlights, and shows none
  assert.deepEqual(Object.keys(shown[1]).sort(), ['date', 'event', 'label', 'matchId', 'stage', 'teams', 'videoId']);
});

test('watched replays: kept by match id, newest last; anything stored that isn\'t a list of ids reads as none', () => {
  // Kept by the match: a replaced upload (a new video id) keeps its mark, and another match keeps its own
  let ids = markWatched([], 7, true);
  ids = markWatched(ids, 9, true);
  assert.deepEqual(ids, [7, 9]);
  assert.deepEqual(markWatched(ids, 7, true), [9, 7]);
  assert.deepEqual(markWatched(ids, 7, false), [9]);
  assert.deepEqual(markWatched(ids, 8, false), [7, 9]);
  assert.deepEqual(parseWatched(JSON.stringify(ids)), [7, 9]);

  // Corrupt or foreign storage leaves the page usable: no marks, and the next mark writes a clean list
  for (const raw of [null, '', '{', 'null', '42', '"7"', '{"7":true}', '[{"id":7}]']) assert.deepEqual(parseWatched(raw), [], String(raw));
  assert.deepEqual(parseWatched('[7, "9", -1, 0, 1.5, null, 7, 1e300, 11]'), [7, 11]);

  // Only the newest marks are kept
  const many = Array.from({ length: WATCHED_LIMIT + 5 }, (_, index) => index + 1);
  assert.equal(parseWatched(JSON.stringify(many)).length, WATCHED_LIMIT);
  assert.equal(parseWatched(JSON.stringify(many))[0], 6);
  assert.deepEqual(markWatched(many.slice(0, WATCHED_LIMIT), 999, true).slice(-2), [WATCHED_LIMIT, 999]);
  assert.equal(markWatched(many.slice(0, WATCHED_LIMIT), 999, true).length, WATCHED_LIMIT);

  // The progress counts the listed matches only
  assert.equal(watchedCount([1, 2, 3], new Set([2, 3, 40])), 2);
  assert.equal(watchedCount([1, 2, 3], new Set()), 0);
});

test('saved replays: kept by match id with what the card showed, newest saved last; storage that isn\'t such a list reads as none', () => {
  const card = (matchId, extra = {}) => ({ matchId, date: '2026-11-02', event: 'IEM Beijing 2026', stage: 'Playoffs · Semifinal 1', teams: ['MOUZ', 'Natus Vincere'], label: 'Must watch', videoId: `v${matchId}`, highlightId: `h${matchId}`, ...extra });
  // What storage keeps: never a video id, nor the label
  assert.deepEqual(savedOf(card(7)), { matchId: 7, event: 'IEM Beijing 2026', stage: 'Playoffs · Semifinal 1', date: '2026-11-02', teams: ['MOUZ', 'Natus Vincere'] });
  let list = markSaved([], savedOf(card(7)), true);
  list = markSaved(list, savedOf(card(9)), true);
  assert.deepEqual(list.map((replay) => replay.matchId), [7, 9]);
  assert.deepEqual(markSaved(list, savedOf(card(7)), true).map((replay) => replay.matchId), [9, 7]);
  assert.deepEqual(markSaved(list, savedOf(card(7)), false).map((replay) => replay.matchId), [9]);
  assert.deepEqual(parseSaved(JSON.stringify(list)), list);
  assert.ok(!JSON.stringify(list).includes('v7') && !JSON.stringify(list).includes('h7'));

  // Corrupt or foreign storage leaves the pages usable: nothing saved, and the next save writes a clean list
  for (const raw of [null, '', '{', 'null', '42', '[7, 9]', '{"matchId":7}', '[[7]]']) assert.deepEqual(parseSaved(raw), [], String(raw));
  const good = savedOf(card(11));
  const bad = [{ ...good, matchId: -1 }, { ...good, matchId: 1.5 }, { ...good, matchId: '11' }, { ...good, event: '' }, { ...good, stage: 'x'.repeat(201) },
    { ...good, date: '2 Nov' }, { ...good, date: '2026-13-45' }, { ...good, teams: ['MOUZ'] }, { ...good, teams: ['MOUZ', 3] }, { ...good, teams: 'MOUZ' }];
  assert.deepEqual(parseSaved(JSON.stringify([...bad, good, { ...good, videoId: 'x', extra: 1 }])), [good]);

  // Only the newest saves are kept
  const many = Array.from({ length: SAVED_LIMIT + 5 }, (_, index) => savedOf(card(index + 1)));
  assert.equal(parseSaved(JSON.stringify(many)).length, SAVED_LIMIT);
  assert.equal(parseSaved(JSON.stringify(many))[0].matchId, 6);
  assert.equal(markSaved(many.slice(0, SAVED_LIMIT), savedOf(card(999)), true).length, SAVED_LIMIT);

  // The Saved view: newest saved first, each with the videos the build has now, or none: unavailable, still listed
  const saved = [7, 8, 9].map((id) => savedOf(card(id)));
  const cards = savedCards(saved, [{ matchId: 7, videoId: 'new7' }, { matchId: 9, highlightId: 'h9' }, { matchId: 40, videoId: 'v40' }]);
  assert.deepEqual(cards.map(({ matchId, videoId, highlightId }) => ({ matchId, videoId, highlightId })), [
    { matchId: 9, videoId: undefined, highlightId: 'h9' },
    { matchId: 8, videoId: undefined, highlightId: undefined },
    { matchId: 7, videoId: 'new7', highlightId: undefined },
  ]);
  assert.deepEqual(cards.map((entry) => Object.keys(entry).sort()), [
    ['date', 'event', 'highlightId', 'matchId', 'stage', 'teams'],
    ['date', 'event', 'matchId', 'stage', 'teams'],
    ['date', 'event', 'matchId', 'stage', 'teams', 'videoId'],
  ]);
});

test('the Saved view plays only the links the data keeps now, of the matches of the last KEEP_DAYS, and nothing else of a match', () => {
  const root = mkdtempSync(join(tmpdir(), 'pce-saved-'));
  try {
    const now = new Date(at(KEEP_DAYS));
    assert.deepEqual(replayLinks(now, root), []);
    const match = (id, start, extra = {}) => ({ id, beginAt: start, scheduledAt: start, status: 'finished', teams: [], winnerId: 1, score: [2, 1], mapSeconds: [3000], ...extra });
    const matches = [match(1, at(0.5)), match(2, at(-0.5)), match(3, at(10)), match(4, null, { scheduledAt: at(12) }), match(5, at(KEEP_DAYS + 1))];
    const link = (matchId, videoId) => ({ matchId, videoId, channelId: 'c' });
    for (const [path, body] of [[MATCHES_DATA, { source: 'PandaScore', matches }], [VODS_DATA, { vods: [link(1, 'v1'), link(2, 'v2'), link(4, 'v4'), link(5, 'v5'), link(6, 'v6')], highlights: [link(1, 'h1'), link(3, 'h3')] }]]) {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(join(root, path), JSON.stringify(body));
    }
    // 2 began more than KEEP_DAYS before the build, 5 hasn't begun, 6 is a match the data lacks; 3 has highlights only
    assert.deepEqual(replayLinks(now, root), [
      { matchId: 1, videoId: 'v1', highlightId: 'h1' },
      { matchId: 3, highlightId: 'h3' },
      { matchId: 4, videoId: 'v4' },
    ]);
    // Data from before highlights: full matches only
    writeFileSync(join(root, VODS_DATA), JSON.stringify({ vods: [link(1, 'v1')] }));
    assert.deepEqual(replayLinks(now, root), [{ matchId: 1, videoId: 'v1' }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the page reads the data file at build time, and lists nothing without one', () => {
  const root = mkdtempSync(join(tmpdir(), 'pce-watch-'));
  try {
    assert.deepEqual(shownEntries(new Date(at(1)), root), []);
    mkdirSync(join(root, WATCH_DATA, '..'), { recursive: true });
    const entry = { matchId: 1, start: START, event: 'IEM Beijing 2026', stage: 'Playoffs', teams: ['A', 'B'], label: 'For fans', videoId: 'v' };
    writeFileSync(join(root, WATCH_DATA), JSON.stringify({ source: 'PandaScore', entries: [entry] }));
    assert.deepEqual(shownEntries(new Date(at(1)), root).map((shown) => shown.videoId), ['v']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the page: one section per event, the event of the list\'s first match first; in each, its labels best first, in the list\'s order', () => {
  const entry = (videoId, event, label, date = '2026-11-02') => ({ videoId, date, event, stage: 'Playoffs', teams: ['A', 'B'], label });
  const list = [
    entry('b1', 'BLAST', 'Must watch', '2026-11-04'),
    entry('i1', 'IEM', 'Must watch', '2026-11-02'),
    entry('b2', 'BLAST', 'Worth a watch', '2026-11-03'),
    entry('i2', 'IEM', 'For fans', '2026-11-05'),
    entry('b3', 'BLAST', 'Worth a watch', '2026-11-01'),
  ];
  const sections = eventSections(list);
  assert.deepEqual(sections.map(({ event, from, to }) => [event, from, to]), [['BLAST', '2026-11-01', '2026-11-04'], ['IEM', '2026-11-02', '2026-11-05']]);
  assert.deepEqual(sections.map((section) => section.groups.map((group) => [group.label, group.entries.map((shown) => shown.videoId)])), [
    [['Must watch', ['b1']], ['Worth a watch', ['b2', 'b3']]],
    [['Must watch', ['i1']], ['For fans', ['i2']]],
  ]);
  // The list's first match opens the page, and every match shows once
  assert.equal(sections[0].groups[0].entries[0], list[0]);
  assert.deepEqual(sections.flatMap((section) => section.groups.flatMap((group) => group.entries)).map((shown) => shown.videoId).sort(), list.map((shown) => shown.videoId).sort());
  assert.ok(sections.every((section) => section.groups.every((group) => LABELS.includes(group.label))));
  assert.deepEqual(eventSections([]), []);
});

test('an event\'s days name the month on both sides: "1-2 Nov" would read as a score', () => {
  assert.equal(dayRange('2026-11-02', '2026-11-02'), '2 Nov 2026');
  assert.equal(dayRange('2026-11-01', '2026-11-02'), '1 Nov - 2 Nov 2026');
  assert.equal(dayRange('2026-11-28', '2026-12-03'), '28 Nov - 3 Dec 2026');
  assert.equal(dayRange('2026-12-30', '2027-01-02'), '30 Dec 2026 - 2 Jan 2027');
});

test('a crest or banner shows only from the registered art, by any of its names; anything else falls back to initials and the page\'s own art', () => {
  const liquid = { names: ['Liquid', 'Team Liquid'], file: 'crests/liq.svg', source: 'https://example.com/liq', permission: 'The owner, 2026-11-29', light: true };
  const navi = { names: ['Natus Vincere'], file: 'crests/navi.svg', source: 'https://example.com/navi', permission: 'The owner, 2026-11-29' };
  const registry = { crests: [liquid, navi], banners: [{ ...navi, names: ['IEM Beijing 2026'], file: 'banners/iem.svg' }] };
  assert.deepEqual(crestOf('Team Liquid', registry), { src: '/art/crests/liq.svg', light: true });
  assert.deepEqual(crestOf('liquid', registry), { src: '/art/crests/liq.svg', light: true });
  assert.deepEqual(crestOf('Natus Vincere', registry), { src: '/art/crests/navi.svg', light: false });
  assert.equal(crestOf('Liquid Gaming', registry), null);
  assert.equal(crestOf('MOUZ', registry), null);
  assert.equal(bannerOf('IEM Beijing 2026', registry), '/art/banners/iem.svg');
  assert.equal(bannerOf('BLAST Open 2026', registry), null);
  assert.deepEqual(['Natus Vincere', 'Team Liquid', 'MOUZ', '100 Thieves', 'The MongolZ', 'Team', 'G2 Esports', 'Ninjas in Pyjamas', '', '!!'].map(initialsOf), ['NV', 'L', 'M', '1T', 'M', 'T', 'G', 'NP', '?', '?']);
  // Every team of the lists seen so far (November 2026) has its crest
  const seen = ['100 Thieves', '9z', 'Astralis', 'Aurora Gaming', 'B8', 'BetBoom Team', 'Chinggis Warriors', 'DENDELE CS', 'Eternal Fire', 'FURIA', 'FUT Esports', 'FaZe', 'FlyQuest', 'G2', 'GOSH', 'Heroic', 'Imperial', 'Legacy', 'Liquid', 'Lynn Vision', 'M80', 'MIBR', 'MOUZ', 'NIP', 'Natus Vincere', 'Nemiga', 'PARIVISION', 'PVISION', 'Spirit', 'THE ONE', 'TYLOO', 'Team Falcons', 'TheMongolz', 'Vitality', 'Wildcard'];
  assert.deepEqual(seen.filter((team) => !crestOf(team)), []);
});

/** The most an artwork file may weigh: a revealed crest loads on the tap. */
const ART_MAX_BYTES = 150_000;
/**
 * The SVG elements an artwork may use, whatever their namespace prefix: shapes, groups and gradients, nothing that runs,
 * animates, embeds or links. Each file is also served at its own address, where a script would run.
 */
const SVG_ELEMENTS = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'switch', 'title', 'desc']);

/**
 * What an SVG holds beyond `SVG_ELEMENTS`: another element (any tag but a closing tag, a comment, a doctype, CDATA or a
 * processing instruction, whatever its name starts with), a stylesheet, a link, a handler, an escape, a doctype, or an
 * attribute value that could name an address (`image-set('//…')`, a relative file).
 */
function svgProblem(svg) {
  const element = [...svg.matchAll(/<(?![/!?])([^\s/>]*)/g)].map((match) => match[1].split(':').pop().toLowerCase()).find((name) => !SVG_ELEMENTS.has(name));
  if (element) return `a <${element}>`;
  if (/<\?xml-stylesheet/i.test(svg)) return 'a stylesheet';
  if (/\shref\s*=|:href\s*=/i.test(svg)) return 'a link';
  if (/\son\w+\s*=/i.test(svg)) return 'a handler';
  if (/&#|\\|javascript:/i.test(svg)) return 'an escape or a script URL';
  if (/<!(?:DOCTYPE|ENTITY)|@import/i.test(svg)) return 'a doctype or an import';
  if (/url\(\s*["']?\s*(?!#)/i.test(svg)) return 'an outside url()';
  // A namespace is named by an address it never fetches. Any other value holds no quote, slash, bracket or reference, so
  // it names no address, only a gradient (`url(#id)`) or a numeric transform.
  for (const [, name, quoted] of svg.matchAll(/\s([^\s=<>]+)\s*=\s*("[^"]*"|'[^']*')/g)) {
    const value = quoted.slice(1, -1);
    if (/^xmlns(?::|$)/.test(name)) {
      if (!/^https?:\/\/[\w./-]+$/.test(value)) return 'a value that could name an address';
      continue;
    }
    const plain = value.replace(/url\(#[\w.-]+\)|\b(?:matrix|translate|scale|rotate|skewX|skewY)\([\d\s.,eE+-]*\)/g, '');
    if (/[()'"/\\&<>]/.test(plain)) return 'a value that could name an address';
  }
  return null;
}

/**
 * What is wrong with a registry of artwork: an entry without names, its permission, an https source or its file, a name
 * two entries share (whatever its case), and an SVG that is too heavy or could run or fetch anything.
 */
function artProblems(registry, dir = ART_DIR) {
  const problems = [];
  for (const kind of ['crests', 'banners']) {
    const names = registry[kind].flatMap((art) => art.names ?? []).map((name) => name.toLowerCase());
    if (new Set(names).size !== names.length) problems.push(`${kind}: a name twice`);
    for (const art of registry[kind]) {
      const name = art.names?.[0];
      if (!art.names?.length || art.names.some((other) => !other.trim()) || !art.permission?.trim()) problems.push(`${kind}: ${name} needs its names and the permission to show it`);
      if (!/^https:\/\//.test(art.source ?? '')) problems.push(`${kind}: ${name}'s source is no https URL`);
      const file = join(dir, art.file ?? '');
      if (!/^[\w./-]+\.(svg|png|webp)$/.test(art.file ?? '') || art.file.includes('..') || !existsSync(file)) {
        problems.push(`${kind}: ${name}'s file ${dir}/${art.file} is missing`);
        continue;
      }
      if (statSync(file).size > ART_MAX_BYTES) problems.push(`${kind}: ${name}'s file weighs more than ${ART_MAX_BYTES} bytes`);
      const unsafe = art.file.endsWith('.svg') ? svgProblem(readFileSync(file, 'utf8')) : null;
      if (unsafe) problems.push(`${kind}: ${name}'s SVG holds ${unsafe}, beyond plain shapes`);
    }
  }
  return problems;
}

test('every artwork in art.json is a light, safe file of public/art with its source and the permission to show it', () => {
  assert.deepEqual(artProblems(ART_REGISTRY), []);
  // The check bites: each entry here lacks one thing
  const dir = mkdtempSync(join(tmpdir(), 'pce-art-'));
  try {
    writeFileSync(join(dir, 'liq.svg'), '<svg/>');
    writeFileSync(join(dir, 'heavy.svg'), `<svg>${' '.repeat(ART_MAX_BYTES)}</svg>`);
    const unsafe = {
      'script.svg': ['<svg><script>alert(1)</script></svg>', /a <script>/],
      'namespaced.svg': ['<svg><s:script xmlns:s="http://www.w3.org/2000/svg">alert(1)</s:script></svg>', /a <script>/],
      'animate.svg': ['<svg><a><animate attributeName="href" values="javascript:alert(1)"/></a></svg>', /a <a>/],
      'handler.svg': ['<svg onload="alert(1)"/>', /a handler/],
      'link.svg': ['<svg><path xlink:href="#x"/></svg>', /a link/],
      'escaped.svg': ['<svg><path d="M0" style="fill:u\\72l(https://example.com/x)"/></svg>', /an escape/],
      'reference.svg': ['<svg><path fill="&#106;"/></svg>', /an escape/],
      'remote.svg': ['<svg><path style="fill:url(https://example.com/x)"/></svg>', /an outside url/],
      'doctype.svg': ['<!DOCTYPE svg [<!ENTITY x "y">]><svg/>', /a doctype/],
      'underscored.svg': ['<svg><_:script xmlns:_="http://www.w3.org/2000/svg">alert(1)</_:script></svg>', /a <script>/],
      'accented.svg': ['<svg><é:script xmlns:é="http://www.w3.org/2000/svg">alert(1)</é:script></svg>', /a <script>/],
      'image-set.svg': ['<svg style="background-image:image-set(\'http://tracker.test/x.png\' 1x)"/>', /could name an address/],
      'protocol-relative.svg': ['<svg style="background-image:image-set(\'//tracker.test/x.png\' 1x)"/>', /could name an address/],
      'relative.svg': ['<svg><rect style="mask-image:image-set(\'x.png\' 1x)"/></svg>', /could name an address/],
      'hidden-in-xmlns.svg': ['<svg><title> xmlns=\'</title><rect style="cursor:image-set(//tracker.test/x.png 1x)"/>\'</title></svg>', /could name an address/],
      'quoted.svg': ['<svg style="background-image:image-set(/* xmlns=\'*/&quot;http://tracker.test/x.png&quot;/*\' */ 1x)"/>', /could name an address/],
      'stylesheet.svg': ['<?xml-stylesheet href="s.css"?><svg/>', /a stylesheet/],
    };
    for (const [file, [svg]] of Object.entries(unsafe)) writeFileSync(join(dir, file), svg);
    // A gradient a shape fills itself with is fine
    writeFileSync(join(dir, 'gradient.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="a" gradientTransform="matrix(1 0 0 -1 0 1.5e2)"><stop/></linearGradient></defs><path fill="url(#a)" transform="translate(-2,3)"/></svg>');
    const good = { names: ['Liquid', 'Team Liquid'], file: 'liq.svg', source: 'https://example.com/liq', permission: 'The owner, 2026-11-29' };
    assert.deepEqual(artProblems({ crests: [good, { ...good, names: ['Gradient'], file: 'gradient.svg' }], banners: [] }, dir), []);
    for (const [file, [, problem]] of Object.entries(unsafe)) assert.match(artProblems({ crests: [{ ...good, file }], banners: [] }, dir).join('\n'), problem, file);
    const bad = [
      [{ ...good, permission: ' ' }, /permission/],
      [{ ...good, names: [] }, /needs its names/],
      [{ ...good, source: 'http://example.com/liq' }, /no https URL/],
      [{ ...good, file: 'mouz.svg' }, /mouz\.svg is missing/],
      [{ ...good, file: '../liq.svg' }, /is missing/],
      [{ ...good, file: 'heavy.svg' }, /weighs more/],
    ];
    for (const [art, problem] of bad) assert.match(artProblems({ crests: [], banners: [art] }, dir).join('\n'), problem);
    assert.match(artProblems({ crests: [good, { ...good, names: ['team liquid'] }], banners: [] }, dir).join('\n'), /a name twice/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
