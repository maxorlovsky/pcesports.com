// The matches and vods domains' rules: the tier rule and the merge, the matcher and its rematch guard, YouTube's
// 30-day rule, and that no client error repeats a secret.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEEP_DAYS, fetchPandaScoreMatches, fetchWindow, mergeMatches, toMatch } from '../app/domains/matches/index.ts';
import {
  MAX_AGE_DAYS, REFRESH_DAYS, applyRefresh, dueForRefresh, durationSeconds, linkHighlights, linkVods, missingVods, pruneUploads, unmatchedHighlights, unmatchedUploads, youtubeClient,
} from '../app/domains/vods/index.ts';
import { BLAST_HIGHLIGHTS, BLAST_VODS, ESL_ARCHIVES, ESL_HIGHLIGHTS, ESL_MAIN, PGL_HIGHLIGHTS, PGL_MAIN, PGL_VODS, rawMatch, upload } from './fixtures/cs2.mjs';

const DAY = 24 * 3600e3;
const at = (iso, hours = 0) => new Date(Date.parse(iso) + hours * 3600e3).toISOString();
const ALL_CHANNELS = new Set([ESL_ARCHIVES, PGL_VODS]);

test('the tier rule keeps PandaScore tier s and a from a known league only', () => {
  const start = '2026-11-02T02:00:00Z';
  assert.equal(toMatch(rawMatch({ id: 1, start }))?.organizer, 'ESL');
  assert.equal(toMatch(rawMatch({ id: 2, start, league: 'PGL Masters', tier: 'a' }))?.organizer, 'PGL');
  assert.equal(toMatch(rawMatch({ id: 3, start, tier: 'b' })), null);
  assert.equal(toMatch(rawMatch({ id: 4, start, league: 'CCT Europe', tier: 's' })), null);
  assert.equal(toMatch(rawMatch({ id: 5, start, league: 'toString' })), null);
});

test('a match record holds its teams, result and times, in team order', () => {
  const match = toMatch(rawMatch({ id: 7, start: '2026-11-02T02:00:00Z', teams: ['mouz', 'navi'] }));
  assert.deepEqual(match.teams.map((team) => team.name), ['MOUZ', 'Natus Vincere']);
  assert.deepEqual(match.score, [2, 1]);
  assert.equal(match.winnerId, 3240);
  assert.equal(match.beginAt, '2026-11-02T02:00:00Z');
});

test('a fetch replaces its window and keeps the stored matches outside it until they are 30 days old', () => {
  const now = new Date('2026-11-20T12:00:00Z');
  const window = fetchWindow(now);
  const old = toMatch(rawMatch({ id: 1, start: at(now.toISOString(), -(KEEP_DAYS + 1) * 24) }));
  const kept = toMatch(rawMatch({ id: 2, start: at(now.toISOString(), -10 * 24) }));
  const vanished = toMatch(rawMatch({ id: 3, start: at(now.toISOString(), -24) }));
  const updated = toMatch(rawMatch({ id: 4, start: at(now.toISOString(), 24), status: 'not_started' }));
  const fresh = { ...updated, status: 'running' };
  const merged = mergeMatches([old, kept, vanished, updated], [fresh], window, now);
  assert.deepEqual(merged.map((match) => [match.id, match.status]), [[2, 'finished'], [4, 'running']]);
});

test('PandaScore pages until a short page, with the token in the header only', async () => {
  const matches = Array.from({ length: 150 }, (_, i) => rawMatch({ id: i + 1, start: '2026-11-02T02:00:00Z' }));
  const seen = [];
  const fetch = async (url, init) => {
    seen.push({ url, auth: init.headers.Authorization });
    const page = Number(new URL(url).searchParams.get('page'));
    return new Response(JSON.stringify(matches.slice((page - 1) * 100, page * 100)));
  };
  const result = await fetchPandaScoreMatches({ token: 'secret-token', from: new Date('2026-11-01'), to: new Date('2026-11-10'), fetch });
  assert.equal(result.matches.length, 150);
  assert.equal(result.requests, 2);
  assert.ok(seen.every(({ url, auth }) => !url.includes('secret-token') && auth === 'Bearer secret-token'));
  const failing = async () => new Response(JSON.stringify({ error: 'Token is invalid' }), { status: 401 });
  await assert.rejects(fetchPandaScoreMatches({ token: 'secret-token', from: new Date(), to: new Date(), fetch: failing }), (error) => !error.message.includes('secret-token') && /Token is invalid/.test(error.message));
});

test('a YouTube error never repeats the key, though the request URL holds it', async () => {
  const thrower = async (url) => {
    throw new Error(`connect failed for ${url}`);
  };
  await assert.rejects(youtubeClient({ key: 'yt-secret', fetch: thrower }).videos(['a']), (error) => !error.message.includes('yt-secret') && /<key>/.test(error.message));
  const denied = async () => new Response(JSON.stringify({ error: { message: 'API key yt-secret not valid' } }), { status: 400 });
  await assert.rejects(youtubeClient({ key: 'yt-secret', fetch: denied }).videos(['a']), (error) => !error.message.includes('yt-secret'));
});

test('YouTube durations parse as returned, and only full-match lengths count', () => {
  assert.equal(durationSeconds('PT1H32M10S'), 5530);
  assert.equal(durationSeconds('P0D'), 0);
  assert.equal(durationSeconds('PT'), null);
  assert.equal(durationSeconds(''), null);
});

const START = '2026-11-02T02:00:00Z';
const match = (id, overrides = {}) => toMatch(rawMatch({ id, start: START, ...overrides }));

test('the matcher links the organiser VOD channel upload naming both teams and the event, and nothing else', () => {
  const uploads = [
    upload({ id: 'broadcast', title: 'Natus Vincere vs Team Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 1), duration: 'PT9H' }),
    upload({ id: 'clip', title: 'NAVI vs Falcons - IEM Beijing 2026 - Highlights', publishedAt: at(START, 1), duration: 'PT5M' }),
    upload({ id: 'other-event', title: 'NAVI vs Falcons - IEM Cologne 2026 - Group A', publishedAt: at(START, 2) }),
    upload({ id: 'pgl', channelId: PGL_VODS, title: 'NAVI vs Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 2) }),
    upload({ id: 'live', title: 'NAVI vs Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 2), duration: 'P0D', live: 'live' }),
    upload({ id: 'before', title: 'NAVI vs Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, -1) }),
    upload({ id: 'vod', title: 'Falcons vs. NAVI - IEM Beijing 2026 - Group A', publishedAt: at(START, 3) }),
  ];
  const { links } = linkVods([match(1)], uploads, [], ALL_CHANNELS);
  assert.deepEqual(links, [{ matchId: 1, videoId: 'vod', channelId: ESL_ARCHIVES }]);
});

test('the matcher reads aliases.json for spellings PandaScore lacks', () => {
  const uploads = [upload({ id: 'pv', title: 'PVISION vs. MOUZ - IEM Beijing 2026 - Group B', publishedAt: at(START, 2) })];
  assert.equal(linkVods([match(1, { teams: ['mouz', 'parivision'] })], uploads, [], ALL_CHANNELS).links.length, 1);
});

test('rematch guard: with the first meeting VOD missing, the second meeting VOD is never linked to the first', () => {
  const first = match(1);
  const second = match(2, { start: at(START, 30) });
  const secondVod = upload({ id: 'second', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 33) });
  const { links } = linkVods([first, second], [secondVod], [], ALL_CHANNELS);
  assert.deepEqual(links.map((link) => [link.matchId, link.videoId]), [[2, 'second']]);
  const firstVod = upload({ id: 'first', title: 'Falcons vs. NAVI - IEM Beijing 2026 - Group A', publishedAt: at(START, 3) });
  assert.deepEqual(linkVods([first, second], [secondVod, firstVod], [], ALL_CHANNELS).links.map((link) => [link.matchId, link.videoId]), [[1, 'first'], [2, 'second']]);
});

test('a canceled or forfeited rematch neither takes the first meeting VOD nor cuts its window short', () => {
  const first = match(1);
  const vod = upload({ id: 'first', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 4) });
  const forfeited = { ...match(2, { start: at(START, 3) }), forfeit: true };
  assert.deepEqual(linkVods([first, forfeited], [vod], [], ALL_CHANNELS).links.map((link) => [link.matchId, link.videoId]), [[1, 'first']]);
  // A forfeit has no VOD of its own, whatever upload names its teams
  const after = upload({ id: 'later', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 6) });
  assert.deepEqual(linkVods([forfeited], [after], [], ALL_CHANNELS).links, []);
  const canceled = match(3, { start: at(START, 3), status: 'canceled' });
  assert.deepEqual(linkVods([first, canceled], [vod], [], ALL_CHANNELS).links.map((link) => [link.matchId, link.videoId]), [[1, 'first']]);
});

test('a rematch whose status is behind still ends the first meeting window; postponed is no exception', () => {
  const first = match(1);
  const secondVod = upload({ id: 'second', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 33) });
  for (const status of ['not_started', 'postponed']) {
    const second = match(2, { start: at(START, 30), status });
    assert.deepEqual(linkVods([first, second], [secondVod], [], ALL_CHANNELS).links, [], status);
  }
});

test('a stored link that no longer fits its match goes, and its VOD can move to the right one', () => {
  const first = match(1);
  const second = match(2, { start: at(START, 30) });
  const secondVod = upload({ id: 'second', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 33) });
  // Linked to the first meeting while the rematch was unknown: the rematch now ends that window, and takes its VOD
  const wrong = [{ matchId: 1, videoId: 'second', channelId: ESL_ARCHIVES }];
  assert.deepEqual(linkVods([first, second], [secondVod], wrong, ALL_CHANNELS).links.map((link) => [link.matchId, link.videoId]), [[2, 'second']]);
  // A match that turned out canceled or forfeited loses its link, kept upload or not
  const kept = [{ matchId: 1, videoId: 'old', channelId: ESL_ARCHIVES }];
  assert.deepEqual(linkVods([match(1, { status: 'canceled' })], [], kept, ALL_CHANNELS).links, []);
  assert.deepEqual(linkVods([{ ...first, forfeit: true }], [], kept, ALL_CHANNELS).links, []);
  // With new links off (PandaScore failed), the stored ones that fit stay and nothing new is linked
  const vod = upload({ id: 'vod', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 3) });
  assert.deepEqual(linkVods([first, match(3, { teams: ['mouz', 'vitality'] })], [vod], [{ matchId: 3, videoId: 'v3', channelId: ESL_ARCHIVES }], ALL_CHANNELS, { assign: false }).links.map((link) => link.videoId), ['v3']);
});

test('a stored link stays while its match does; a channel the whitelist check stopped links nothing new', () => {
  const stored = [{ matchId: 1, videoId: 'kept', channelId: ESL_ARCHIVES }, { matchId: 9, videoId: 'gone', channelId: ESL_ARCHIVES }];
  const vod = upload({ id: 'vod', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 3) });
  assert.deepEqual(linkVods([match(1)], [vod], stored, ALL_CHANNELS).links.map((link) => link.videoId), ['kept']);
  assert.deepEqual(linkVods([match(2)], [vod], [], new Set([PGL_VODS])).links, []);
  // A channel taken out of channels.json takes its links with it, and only the ids of a stored link are carried
  const extra = [{ matchId: 1, videoId: 'unlisted', channelId: 'UCnotWhitelisted' }];
  assert.deepEqual(linkVods([match(1)], [], extra, ALL_CHANNELS).links, []);
  const padded = [{ matchId: 1, videoId: 'kept', channelId: ESL_ARCHIVES, title: 'leaked' }];
  assert.deepEqual(linkVods([match(1)], [], padded, ALL_CHANNELS).links, [{ matchId: 1, videoId: 'kept', channelId: ESL_ARCHIVES }]);
});

const EVERY_CHANNEL = new Set([ESL_ARCHIVES, PGL_VODS, BLAST_VODS, ESL_HIGHLIGHTS, PGL_HIGHLIGHTS, BLAST_HIGHLIGHTS]);
const pairs = (result) => result.links.map((link) => [link.matchId, link.videoId]);

test('the PGL Major match resolves to its full match on PGL VOD\'s and its official highlights on PGL Counter-Strike Highlights', () => {
  // PandaScore 1816929 and the two videos as the job read them from YouTube (the highlights went up first)
  const m80 = toMatch(rawMatch({ id: 1816929, start: '2026-11-27T12:08:22Z', teams: ['m80', 'thieves'], league: 'PGL Major', serie: 'Singapore 2026', stage: 'Stage 1', name: 'Round 5: M80 vs 100T' }));
  const uploads = [
    upload({ id: 'EtYz0yez64c', channelId: PGL_VODS, title: 'M80 vs 100 Thieves - PGL Major Singapore 2026 - Stage 1', publishedAt: '2026-11-27T15:58:43Z', duration: 'PT2H10M15S' }),
    upload({ id: 'IV96vv75bzw', channelId: PGL_HIGHLIGHTS, title: 'WINNER TO STAGE 2! M80 vs 100 Thieves - HIGHLIGHTS - PGL Major Singapore 2026 - Stage 1 | CS2', publishedAt: '2026-11-27T15:11:19Z', duration: 'PT41M17S' }),
    // The organiser's main channel: a clip, never a link
    upload({ id: 'short', channelId: PGL_MAIN, title: 'M80 vs 100 Thieves - HIGHLIGHTS - PGL Major Singapore 2026 - Stage 1 | CS2', publishedAt: '2026-11-27T16:30:00Z', duration: 'PT45S' }),
  ];
  assert.deepEqual(linkVods([m80], uploads, [], EVERY_CHANNEL).links, [{ matchId: 1816929, videoId: 'EtYz0yez64c', channelId: PGL_VODS }]);
  assert.deepEqual(linkHighlights([m80], uploads, [], EVERY_CHANNEL).links, [{ matchId: 1816929, videoId: 'IV96vv75bzw', channelId: PGL_HIGHLIGHTS }]);
  // The highlights' hook ("WINNER TO STAGE 2!") is no team: without the hook stripped, the title names one side wrong
  const hookless = { ...uploads[1], id: 'other', title: 'WINNER TO STAGE 2 M80 vs 100 Thieves - HIGHLIGHTS - PGL Major Singapore 2026 - Stage 1 | CS2' };
  assert.deepEqual(linkHighlights([m80], [hookless], [], EVERY_CHANNEL).links, []);
});

test('an organiser without highlights: its full match links alone, and another organiser\'s highlights never stand in', () => {
  const blast = match(1, { league: 'BLAST Rivals', serie: 'Hong Kong 2026' });
  const uploads = [
    upload({ id: 'full', channelId: BLAST_VODS, title: 'NAVI vs Falcons - BLAST Rivals Hong Kong 2026 - Quarter-final', publishedAt: at(START, 3) }),
    // ESL's highlights channel, naming BLAST's event: not BLAST's own channel
    upload({ id: 'esl', channelId: ESL_HIGHLIGHTS, title: 'NAVI vs Falcons - HIGHLIGHTS - BLAST Rivals Hong Kong 2026 | CS2', publishedAt: at(START, 4), duration: 'PT30M' }),
  ];
  assert.deepEqual(pairs(linkVods([blast], uploads, [], EVERY_CHANNEL)), [[1, 'full']]);
  assert.deepEqual(linkHighlights([blast], uploads, [], EVERY_CHANNEL).links, []);
  // A highlights channel the whitelist check stopped links nothing new either
  const own = upload({ id: 'own', channelId: BLAST_HIGHLIGHTS, title: 'QUARTER-FINALS! NAVI vs Falcons - Official Highlights - BLAST Rivals Hong Kong 2026', publishedAt: at(START, 4), duration: 'PT30M' });
  assert.deepEqual(pairs(linkHighlights([blast], [own], [], EVERY_CHANNEL)), [[1, 'own']]);
  assert.deepEqual(linkHighlights([blast], [own], [], new Set([BLAST_VODS])).links, []);
});

test('highlights and an ambiguous rematch: each meeting takes only the highlights published in its own window', () => {
  const first = match(1);
  const second = match(2, { start: at(START, 30) });
  const title = (hook) => `${hook}NAVI vs Falcons - HIGHLIGHTS - IEM Beijing 2026 | CS2`;
  const secondHl = upload({ id: 'second', channelId: ESL_HIGHLIGHTS, title: title('WINNER TO GRAND FINAL! '), publishedAt: at(START, 34), duration: 'PT55M' });
  // The first meeting's highlights missing: one video after the rematch began could be either meeting's, so neither
  // gets it (a missed highlight beats a wrong one)
  assert.deepEqual(linkHighlights([first, second], [secondHl], [], EVERY_CHANNEL).links, []);
  // A meeting more than the publish window before is no doubt
  assert.deepEqual(pairs(linkHighlights([first, match(2, { start: at(START, 80) })], [{ ...secondHl, publishedAt: at(START, 84) }], [], EVERY_CHANNEL)), [[2, 'second']]);
  // A rematch whose status is behind still ends the first meeting's window
  assert.deepEqual(linkHighlights([first, match(2, { start: at(START, 30), status: 'not_started' })], [secondHl], [], EVERY_CHANNEL).links, []);
  const firstHl = upload({ id: 'first', channelId: ESL_HIGHLIGHTS, title: title(''), publishedAt: at(START, 5), duration: 'PT25M' });
  assert.deepEqual(pairs(linkHighlights([first, second], [secondHl, firstHl], [], EVERY_CHANNEL)), [[1, 'first'], [2, 'second']]);
  // Two candidates for one match: a missed highlight beats a wrong one, so neither links, and the report lists both
  const again = upload({ id: 'again', channelId: ESL_HIGHLIGHTS, title: title('WIN OR GO HOME! '), publishedAt: at(START, 6), duration: 'PT25M' });
  const result = linkHighlights([first], [firstHl, again], [], EVERY_CHANNEL);
  assert.deepEqual(result.links, []);
  assert.deepEqual(result.ambiguous, [{ matchId: 1, videoIds: ['first', 'again'] }]);
  assert.deepEqual(unmatchedHighlights([firstHl, again], result.links).map((u) => u.id), ['first', 'again']);
  // A stored link that the late-reported rematch's window now excludes goes, and the rematch takes it
  assert.deepEqual(pairs(linkHighlights([first, second], [secondHl, firstHl], [{ matchId: 1, videoId: 'second', channelId: ESL_HIGHLIGHTS }], EVERY_CHANNEL)), [[1, 'first'], [2, 'second']]);
  // The full match keeps its own rule: the earliest candidate after the rematch began
  const secondVod = upload({ id: 'second-vod', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 33) });
  assert.deepEqual(pairs(linkVods([first, second], [secondVod], [], EVERY_CHANNEL)), [[2, 'second-vod']]);
});

test('a stored highlight is held to the same rules on every run: a second candidate or a late-reported meeting takes it away', () => {
  const first = match(1);
  const second = match(2, { start: at(START, 30) });
  const hl = (id, hours) => upload({ id, channelId: ESL_HIGHLIGHTS, title: 'NAVI vs Falcons - HIGHLIGHTS - IEM Beijing 2026 | CS2', publishedAt: at(START, hours), duration: 'PT25M' });
  const storedFirst = [{ matchId: 1, videoId: 'a', channelId: ESL_HIGHLIGHTS }];
  assert.deepEqual(pairs(linkHighlights([first], [hl('a', 5)], storedFirst, EVERY_CHANNEL)), [[1, 'a']]);
  // A second candidate since: neither, as on a cold run, and the report lists both
  const doubled = linkHighlights([first], [hl('a', 5), hl('b', 6)], storedFirst, EVERY_CHANNEL);
  assert.deepEqual([doubled.links, doubled.ambiguous], [[], [{ matchId: 1, videoIds: ['a', 'b'] }]]);
  // Linked to a match whose earlier meeting PandaScore reported later: that meeting has none, so neither has any
  const storedSecond = [{ matchId: 2, videoId: 'c', channelId: ESL_HIGHLIGHTS }];
  assert.deepEqual(pairs(linkHighlights([second], [hl('c', 34)], storedSecond, EVERY_CHANNEL)), [[2, 'c']]);
  assert.deepEqual(linkHighlights([first, second], [hl('c', 34)], storedSecond, EVERY_CHANNEL).links, []);
  // Once its upload is no longer kept, a stored link stays as it is; a stopped channel doesn't make it doubtful
  assert.deepEqual(pairs(linkHighlights([first, second], [], storedSecond, EVERY_CHANNEL)), [[2, 'c']]);
  assert.deepEqual(pairs(linkHighlights([first], [hl('a', 5)], storedFirst, new Set())), [[1, 'a']]);
  // A full match keeps its stored link, as before
  const vods = [upload({ id: 'v1', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 3) }), upload({ id: 'v2', title: 'NAVI vs. Falcons - IEM Beijing 2026 - Group A', publishedAt: at(START, 4) })];
  assert.deepEqual(pairs(linkVods([first], vods, [{ matchId: 1, videoId: 'v2', channelId: ESL_ARCHIVES }], EVERY_CHANNEL)), [[1, 'v2']]);
});

test('unofficial or mislabeled clips are never a match\'s highlights, nor its full match', () => {
  const navi = match(1);
  const clip = (id, channelId, title, duration = 'PT25M', hours = 4) => upload({ id, channelId, title, publishedAt: at(START, hours), duration });
  const uploads = [
    clip('fan', 'UCsomeFanChannel', 'NAVI vs Falcons - HIGHLIGHTS - IEM Beijing 2026 | CS2'),
    clip('main', ESL_MAIN, 'NAVI vs Falcons - HIGHLIGHTS - IEM Beijing 2026 | CS2'),
    clip('moments', ESL_HIGHLIGHTS, 'BEST CLUTCHES of NAVI vs Falcons - IEM Beijing 2026 | CS2'),
    clip('roundup', ESL_HIGHLIGHTS, 'BEST MOMENTS of IEM Beijing 2026 Group Stage | CS2'),
    clip('short', ESL_HIGHLIGHTS, 'NAVI vs Falcons - HIGHLIGHTS - IEM Beijing 2026 | CS2', 'PT59S'),
    clip('live', ESL_HIGHLIGHTS, 'NAVI vs Falcons - HIGHLIGHTS - IEM Beijing 2026 | CS2', 'P0D'),
    clip('unlabelled', ESL_HIGHLIGHTS, 'NAVI vs Falcons - IEM Beijing 2026 - Group A', 'PT1H40M'),
    clip('other-event', ESL_HIGHLIGHTS, 'NAVI vs Falcons - HIGHLIGHTS - IEM Cologne 2026 | CS2'),
    clip('other-team', ESL_HIGHLIGHTS, 'NAVI vs MOUZ - HIGHLIGHTS - IEM Beijing 2026 | CS2'),
    // Highlights on the full-match channel, long enough for one: neither cut
    clip('mislabeled', ESL_ARCHIVES, 'NAVI vs Falcons - Highlights - IEM Beijing 2026 - Group A', 'PT55M'),
  ];
  uploads.find((u) => u.id === 'live').liveBroadcastContent = 'live';
  assert.deepEqual(linkHighlights([navi], uploads, [], new Set([...EVERY_CHANNEL, ESL_MAIN, 'UCsomeFanChannel'])).links, []);
  assert.deepEqual(linkVods([navi], uploads, [], new Set([...EVERY_CHANNEL, ESL_MAIN, 'UCsomeFanChannel'])).links, []);
  assert.deepEqual(unmatchedHighlights(uploads, []).map((u) => u.id), ['other-event', 'other-team']);
  // A stored highlight from a channel no longer listed as a highlights one goes; only its ids are carried over
  assert.deepEqual(linkHighlights([navi], [], [{ matchId: 1, videoId: 'x', channelId: ESL_ARCHIVES }], EVERY_CHANNEL).links, []);
  assert.deepEqual(linkHighlights([navi], [], [{ matchId: 1, videoId: 'x', channelId: ESL_HIGHLIGHTS, title: 'leaked' }], EVERY_CHANNEL).links, [{ matchId: 1, videoId: 'x', channelId: ESL_HIGHLIGHTS }]);
});

test('the report lists finished matches with no VOD after 12 h and full-length uploads no match links', () => {
  const now = new Date(at(START, 13));
  const lonely = upload({ id: 'lonely', title: 'Spirit vs. G2 - IEM Beijing 2026 - Group A', publishedAt: at(START, 3) });
  assert.deepEqual(missingVods([match(1), match(2, { start: at(START, 2) })], [], now).map((m) => m.id), [1]);
  assert.deepEqual(unmatchedUploads([lonely], []).map((u) => u.id), ['lonely']);
});

test('stored links are re-read every 7 days, and a video YouTube no longer returns is dropped', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const links = [
    { matchId: 1, videoId: 'fresh', channelId: ESL_ARCHIVES },
    { matchId: 2, videoId: 'stale', channelId: ESL_ARCHIVES },
    { matchId: 3, videoId: 'deleted', channelId: ESL_ARCHIVES },
    { matchId: 4, videoId: 'moved', channelId: ESL_ARCHIVES },
    { matchId: 5, videoId: 'unknown', channelId: ESL_ARCHIVES },
  ];
  const ago = (days) => new Date(now.getTime() - days * DAY).toISOString();
  const refreshed = { fresh: ago(1), stale: ago(REFRESH_DAYS), deleted: ago(8), moved: ago(9) };
  const due = dueForRefresh(links, refreshed, now);
  assert.deepEqual(due, ['stale', 'deleted', 'moved', 'unknown']);
  const found = [upload({ id: 'stale', publishedAt: ago(20), title: 'x' }), upload({ id: 'moved', channelId: PGL_VODS, publishedAt: ago(20), title: 'x' }), upload({ id: 'unknown', publishedAt: ago(20), title: 'x' })];
  const result = applyRefresh(links, refreshed, due, found, now);
  assert.deepEqual(result.links.map((link) => link.videoId), ['fresh', 'stale', 'unknown']);
  assert.deepEqual(result.dropped.map(({ link, reason }) => [link.videoId, reason]), [['deleted', 'deleted'], ['moved', 'moved']]);
  assert.deepEqual(result.refreshed, { fresh: ago(1), stale: now.toISOString(), unknown: now.toISOString() });
});

test('when the refresh fails, a link last read 30 days ago or more is dropped anyway', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const links = [{ matchId: 1, videoId: 'old', channelId: ESL_ARCHIVES }, { matchId: 2, videoId: 'recent', channelId: ESL_ARCHIVES }];
  const refreshed = { old: new Date(now.getTime() - MAX_AGE_DAYS * DAY).toISOString(), recent: new Date(now.getTime() - 8 * DAY).toISOString() };
  const result = applyRefresh(links, refreshed, [], [], now);
  assert.deepEqual(result.links.map((link) => link.videoId), ['recent']);
  assert.deepEqual(result.dropped.map(({ reason }) => reason), ['expired']);
});

test('uploads kept on the machine go 14 days after they were last read', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const kept = pruneUploads({ a: { readAt: '2026-11-20T00:00:00Z' }, b: { readAt: '2026-11-17T00:00:00Z' } }, now);
  assert.deepEqual(Object.keys(kept), ['a']);
});
