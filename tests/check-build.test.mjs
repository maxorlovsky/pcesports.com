// tools/check-build.mjs on a small hand-made build: what passes, and each kind of build it must stop.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { MATCHES_FILE, VODS_FILE, WATCH_FILE } from '../tools/data-job/job.mjs';
import { buildData, checkBuild, guidePages } from '../tools/check-build.mjs';

const SITE = 'https://www.pcesports.com';
const GUIDE_PAGES = guidePages();
const [GUIDE_LIST, FIRST_GUIDE] = GUIDE_PAGES;
let dir;

function page({ title = 'A page', path, body, noindex = false }) {
  const url = `${SITE}${path}`;
  return `<!DOCTYPE html><html><head><title>${title}</title><meta name="description" content="About it">`
    + (path ? `<link rel="canonical" href="${url}"><meta property="og:url" content="${url}">` : '')
    + (noindex ? '<meta name="robots" content="noindex">' : '')
    + `<meta property="og:title" content="${title}"><meta property="og:description" content="About it">`
    + `<meta property="og:image" content="${SITE}/og.png"><meta property="og:type" content="website">`
    + `</head><body><main>${body}</main></body></html>`;
}

function build(change = {}, data = { matches: [], entries: [] }) {
  dir = mkdtempSync(join(tmpdir(), 'pce-build-'));
  const files = {
    'index.html': page({ path: '/watch', body: '<h2>What should I watch?</h2>' }),
    'watch.html': page({ path: '/watch', body: '<h2>What should I watch?</h2>' }),
    'privacy.html': page({ path: '/privacy', body: '<h2>What we collect</h2>' }),
    'watch/saved.html': page({ body: '<h1>Saved replays</h1>', noindex: true }),
    '404.html': page({ body: '<h1>This page is not here</h1>', noindex: true }),
    ...Object.fromEntries(GUIDE_PAGES.map((guide) => [guide.file, page({ path: guide.path, body: [guide.text].flat().map((text) => `<h2>${text.replace(/"/g, '&quot;')}</h2>`).join('') })])),
    'sitemap.xml': `<urlset>${['/watch', '/privacy', ...GUIDE_PAGES.map((guide) => guide.path)].map((path) => `<url><loc>${SITE}${path}</loc></url>`).join('')}</urlset>`,
    'robots.txt': `User-agent: *\nSitemap: ${SITE}/sitemap.xml\n`,
    'og.png': 'png',
    '_nuxt/app.js': 'console.log(1)',
    ...change,
  };
  for (const [name, content] of Object.entries(files)) {
    if (content === null) continue;
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return checkBuild(dir, { data });
}

afterEach(() => rmSync(dir, { recursive: true, force: true }));

test('a whole build passes', () => {
  assert.deepEqual(build(), []);
});

const broken = [
  ['a missing page', { 'privacy.html': null }, /privacy\.html is missing/],
  ['content built by a script only', { 'index.html': page({ path: '/watch', body: '<div id="app"></div>' }) }, /"What should I watch\?" is not in its HTML/],
  ['content only in an inline script', { 'index.html': page({ path: '/watch', body: '<script>window.data = "What should I watch?"</script>' }) }, /"What should I watch\?" is not in its HTML/],
  ['a wrong canonical', { 'privacy.html': page({ path: '/privacy/', body: 'What we collect' }) }, /canonical is .*\/privacy\/, expected/],
  ['a page without a title', { 'index.html': page({ path: '/watch', body: 'What should I watch?' }).replace(/<title>.*<\/title>/, '') }, /index\.html: no <title>/],
  ['an indexable 404 page', { '404.html': page({ body: 'This page is not here' }) }, /the 404 page is not noindex/],
  ['a noindex page', { 'privacy.html': page({ path: '/privacy', body: 'What we collect', noindex: true }) }, /noindex on an indexable page/],
  ['an indexable Saved view', { 'watch/saved.html': page({ body: '<h1>Saved replays</h1>' }) }, /watch\/saved\.html: the page is not noindex/],
  ['a Saved view with a canonical URL', { 'watch/saved.html': page({ path: '/watch/saved', body: '<h1>Saved replays</h1>', noindex: true }) }, /watch\/saved\.html: the page has a canonical URL/],
  ['a sitemap that lists the Saved view', { 'sitemap.xml': `<urlset>${['/watch', '/watch/saved', '/privacy', ...GUIDE_PAGES.map((guide) => guide.path)].map((path) => `<url><loc>${SITE}${path}</loc></url>`).join('')}</urlset>` }, /sitemap\.xml lists/],
  ['a home page with its own address', { 'index.html': page({ path: '/', body: 'What should I watch?' }) }, /index\.html: canonical is .*\.com\/, expected .*\/watch/],
  ['a sitemap that lists the home page too', { 'sitemap.xml': `<urlset>${['/', '/watch', '/privacy', ...GUIDE_PAGES.map((guide) => guide.path)].map((path) => `<url><loc>${SITE}${path}</loc></url>`).join('')}</urlset>` }, /sitemap\.xml lists/],
  ['a sitemap missing a page', { 'sitemap.xml': `<urlset><url><loc>${SITE}/</loc></url></urlset>` }, /sitemap\.xml lists/],
  ['a missing guide', { [FIRST_GUIDE.file]: null }, new RegExp(`${FIRST_GUIDE.file} is missing`)],
  ['a guide without its body', { [FIRST_GUIDE.file]: page({ path: FIRST_GUIDE.path, body: '<div id="app"></div>' }) }, /is not in its HTML/],
  ['the guides list missing a guide', { [GUIDE_LIST.file]: page({ path: '/guides', body: GUIDE_LIST.text.slice(2).join(' ') }) }, /guides\.html: ".+" is not in its HTML/],
  ['a guide missing a later block', { [FIRST_GUIDE.file]: page({ path: FIRST_GUIDE.path, body: FIRST_GUIDE.text.slice(0, -1).map((text) => `<p>${text}</p>`).join('') }) }, /is not in its HTML/],
  ['robots.txt without the sitemap', { 'robots.txt': 'User-agent: *\n' }, /robots\.txt does not name the sitemap/],
  ['the Twitter link', { '_nuxt/app.js': 'href="https://twitter.com/pcesports"' }, /twitter/],
  ['the icon font', { '_nuxt/app.css': '@font-face{font-family:icomoon}' }, /icomoon/],
  ['a source map', { '_nuxt/app.js.map': '{}' }, /a source map/],
  ['the analytics tag in a page', { 'index.html': page({ path: '/watch', body: '<h2>What should I watch?</h2><script async src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>' }) }, /index\.html: names Google's analytics tag/],
  ['a page view sent from a page', { 'privacy.html': page({ path: '/privacy', body: '<h2>What we collect</h2><script>gtag(\'config\', \'G-1\')</script>' }) }, /privacy\.html: names Google's analytics tag/],
];
for (const [name, change, expected] of broken) {
  test(`it stops ${name}`, () => {
    const problems = build(change);
    assert.ok(problems.some((problem) => expected.test(problem)), problems.join('\n') || 'no problem found');
  });
}

// One listed match, MOUZ 2-1 NAVI over three maps, as the data job stores it and lists it.
const LISTED = {
  matches: [{ id: 7, teams: [{ id: 3240, name: 'MOUZ' }, { id: 3216, name: 'Natus Vincere' }], winnerId: 3240, score: [2, 1], bestOf: 3, mapSeconds: [3125, 2710, 3962] }],
  entries: [{ matchId: 7, start: '2026-11-02T02:00:00Z', event: 'IEM Beijing 2026', stage: 'Playoffs · Semifinal 1', teams: ['MOUZ', 'Natus Vincere'], label: 'Must watch', videoId: 'v7' }],
};
/** The Watch page's card of match 7: each side's hidden part as given. */
const card = (first = 'M MOUZ', second = 'NV Natus Vincere', open = '') => '<ol><li class="card top" data-v-1>'
  + '<p>Playoffs · Semifinal 1</p><time datetime="2026-11-02">Mon 2 Nov</time>'
  + `<details class="side side-0" data-v-2${open}><summary>? Team hidden (reveal the first team) Hide the first team</summary>${first}</details> vs `
  + `<details class="side side-1" data-v-2><summary>? Team hidden (reveal the second team) Hide the second team</summary>${second}</details>`
  + '<a aria-label="Watch VOD: IEM Beijing 2026, Playoffs · Semifinal 1, on YouTube" href="https://www.youtube.com/watch?v=v7">Watch VOD ↗</a></li></ol>';
const listedPage = (body, cards = card()) => page({
  path: '/watch',
  body: `<h1>What should I watch?</h1><h2>IEM Beijing 2026</h2><p>1 Nov–2 Nov 2026</p><h3>Must watch · official full-match replays</h3>${cards}${body}`,
}).replace('</head>', '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"></head>');

// A bundle's own code: the router's score field, digits around a minus, `.map(` with a number, and the page's strings
const BUNDLE = 'return{re:o,score:r};const n=e.length-2-1;t.map(e=>e*3);x(`How it works: Never the score.`,"2026-11-02")';

test('a build that lists a match without its result passes, years, sizes and the router\'s own score field and all', () => {
  // A time and a decimal around the score's digits are neither a score nor a spoiler. A loser named as one is no
  // spoiler either, on a page that may name the teams (the Watch page may not, before the tap).
  const index = listedPage('<p>Kick-off 10:2-1 slot, 1.2-1 odds, 2-1:30 runtime</p><p>© 2014-2026</p><p>3125 fans</p><p>The result: a list of matches.</p><svg><path d="M3 0-3 4 2-1z"/></svg>'
    + '<script>window.__NUXT__={};window.__NUXT__.config={public:{},app:{baseURL:"/"}}</script>');
  const privacy = page({ path: '/privacy', body: '<h2>What we collect</h2><p>Natus Vincere won their quarterfinal; winners of the week: none</p>' });
  // Map lengths that are also the event's year and the Open Graph image's width
  const data = { ...LISTED, matches: [{ ...LISTED.matches[0], mapSeconds: [2026, 1200, 3962] }] };
  // A CSS string that a backslash carries over a line break goes on as one word: "2-10", not a score
  const css = '.x::after{content:"Since 2-1\\\n0 BC"}';
  assert.deepEqual(build({ 'index.html': index, 'privacy.html': privacy, '_payload.json': '[{"teams":1,"label":2},["MOUZ","Natus Vincere"],"Must watch"]', '_nuxt/app.js': BUNDLE, '_nuxt/entry.css': css }, data), []);
  // A listed match with no number to look for: nothing to find, and no crash
  const unnumbered = listedPage('<p data-x="1">IEM &#99999999;</p>');
  assert.deepEqual(build({ 'index.html': unnumbered }, { ...LISTED, matches: [{ ...LISTED.matches[0], winnerId: null, mapSeconds: [] }] }), []);
});

test('the Saved view keeps the Watch page\'s rules: no team before the click, and no result of a match whose links it carries', () => {
  const saved = (body) => page({ body: `<h1>Saved replays</h1>${body}`, noindex: true });
  assert.ok(build({ 'watch/saved.html': saved('<p>Natus Vincere</p>') }, LISTED).some((problem) => /watch\/saved\.html: names Natus Vincere before the click/.test(problem)));
  // A match that left the shortlist: only its links ship, and its result may not go with them
  const replayOnly = { matches: LISTED.matches, entries: [], replays: [{ matchId: 7 }] };
  assert.deepEqual(build({ 'watch/saved/_payload.json': '[{"links":1},[{"matchId":7,"videoId":"v7"}]]' }, replayOnly), []);
  const leaked = build({ 'watch/saved/_payload.json': '[{"links":1},[{"matchId":7,"videoId":"v7","winner":3240}]]' }, replayOnly);
  assert.ok(leaked.some((problem) => /holds a match result field/.test(problem)), leaked.join('\n'));
  assert.ok(leaked.some((problem) => /winner's team id or a map length of listed match 7/.test(problem)), leaked.join('\n'));
  assert.ok(build({ 'watch/saved.html': saved('<p>Won 2-1</p>') }, replayOnly).some((problem) => /score or map count of listed match 7/.test(problem)));
});

test('the listed page raises no false alarm, whatever the result: every score, map count and winner', () => {
  const files = { 'index.html': listedPage('<p>For those who follow the event closely.</p>'), '_nuxt/app.js': BUNDLE };
  for (const winnerId of [3240, 3216]) for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) for (let maps = 1; maps <= 5; maps++) {
    const match = { ...LISTED.matches[0], winnerId, score: [a, b], mapSeconds: Array(maps).fill(3000 + maps) };
    assert.deepEqual(build(files, { ...LISTED, matches: [match] }), [], `${a}-${b} over ${maps} maps`);
  }
});

const spoiled = [
  ['the score on the page', { 'index.html': listedPage('<p>MOUZ 2-1 Natus Vincere</p>') }, /holds the score or map count of listed match 7/],
  ['the score the other way round', { 'index.html': listedPage('<p>1 : 2</p>') }, /holds the score or map count of listed match 7/],
  ['the map count on the page', { 'index.html': listedPage('<p>went to 3 maps</p>') }, /holds the score or map count of listed match 7/],
  ['the winner in the payload', { '_payload.json': '[{"teams":1,"w":3},["MOUZ","Natus Vincere"],3240]' }, /_payload\.json: holds a winner's team id or a map length of listed match 7/],
  ['a map length in the page\'s inline payload', { 'index.html': listedPage('<script type="application/json" id="__NUXT_DATA__">[{"m":1},3962]</script>') }, /index\.html: holds a winner's team id or a map length of listed match 7/],
  ['the match record in a script', { '_nuxt/app.js': 'const m={winnerId:3240,score:[2,1]}' }, /_nuxt\/app\.js: holds a match result field \(winnerId:\)/],
  ['the score field in the payload', { '_payload.json': '[{"score":1},[2,1]]' }, /_payload\.json: holds a match result field \("score":\)/],
  ['the score as text in the payload', { '_payload.json': '[{"teams":1,"s":3},["MOUZ","Natus Vincere"],"2-1"]' }, /_payload\.json: holds the score or map count of listed match 7/],
  ['the score in the page\'s inline payload', { 'index.html': listedPage('<script type="application/json" id="__NUXT_DATA__">[{"s":1},"1:2"]</script>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count in the payload', { '_payload.json': '[{"teams":1,"n":2},["MOUZ","Natus Vincere"],"3 maps"]' }, /_payload\.json: holds the score or map count of listed match 7/],
  ['the score in an attribute', { 'index.html': listedPage('<a aria-label="MOUZ won 2-1" href="#">VOD</a>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count in an attribute', { 'index.html': listedPage('<span title="3 maps"></span>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the winner\'s id as a string', { '_payload.json': '[{"w":1},"3240"]' }, /_payload\.json: holds a winner's team id or a map length of listed match 7/],
  ['a result field', { '_payload.json': '[{"result":1},[2,1]]' }, /_payload\.json: holds a match result field \("result":\)/],
  ['the maps field', { '_payload.json': '[{"games":1},[]]' }, /_payload\.json: holds a match result field \("games":\)/],
  ['the winner\'s id in an attribute', { 'index.html': listedPage('<p data-w="3240">MOUZ</p>') }, /index\.html: holds a winner's team id or a map length of listed match 7/],
  ['the score as an HTML entity', { 'index.html': listedPage('<p>2&ndash;1</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score in words', { 'index.html': listedPage('<p>won it 2 to 1</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the deciding map named', { 'index.html': listedPage('<p>decided on map 3</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count in a single-quoted attribute', { 'index.html': listedPage('<span title=\'3 maps\'></span>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the maps field in the inline payload', { 'index.html': listedPage('<script type="application/json" id="__NUXT_DATA__">[{"maps":1},3]</script>') }, /index\.html: holds a match result field \("maps":\)/],
  ['the record in an inline script', { 'index.html': listedPage('<script>window.__NUXT__={data:{x:{winner:3240,maps:3}}}</script>') }, /index\.html: holds a match result field \(winner:\)/],
  ['the winner\'s id in an inline script', { 'index.html': listedPage('<script>window.__W=3240;</script>') }, /index\.html: holds a winner's team id or a map length of listed match 7/],
  ['the score in an inline script', { 'index.html': listedPage('<script>window.__S="2-1"</script>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score in a comment', { 'index.html': listedPage('<!-- 1-2 -->') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score with an em dash', { 'index.html': listedPage('<p>2 — 1</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score with a numeric hyphen', { 'index.html': listedPage('<p>2&#45;1</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the deciding map capitalised', { 'index.html': listedPage('<h3>Map 3: Nuke</h3>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count capitalised', { 'index.html': listedPage('<p>3 Maps</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score with an upper-case hex hyphen', { 'index.html': listedPage('<p>2&#x2D;1</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score with a minus sign', { 'index.html': listedPage('<p>2 − 1</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count with a non-breaking space', { 'index.html': listedPage('<p>3&nbsp;maps</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the winner\'s id ending an inline script', { 'index.html': listedPage('<script>window.__W = 3240\n</script>') }, /index\.html: holds a winner's team id or a map length of listed match 7/],
  ['the winner\'s id as an argument', { 'index.html': listedPage('<script>show(3240)</script>') }, /index\.html: holds a winner's team id or a map length of listed match 7/],
  ['the score ending a sentence', { 'index.html': listedPage('<p>MOUZ won 2-1.</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count ending a sentence', { '_payload.json': '[{"t":1},"It went to 3 maps."]' }, /_payload\.json: holds the score or map count of listed match 7/],
  ['the score after a colon', { 'index.html': listedPage('<p>Score:2-1</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count with a bare non-breaking space', { 'index.html': listedPage('<p>3&nbspmaps</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score with thin spaces and a dash entity', { 'index.html': listedPage('<p>2&thinsp;&dash;&thinsp;1</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count as a label', { 'index.html': listedPage('<dt>Maps:</dt> <dd>3</dd>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count as played', { '_payload.json': '[{"t":1},"Maps played: 3"]' }, /_payload\.json: holds the score or map count of listed match 7/],
  ['the map count as a compound', { 'index.html': listedPage('<p>a 3-map series</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count as a 3-mapper', { 'index.html': listedPage('<p>a 3-mapper</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score in a Windows-1252 reference', { 'index.html': listedPage('<p>2&#150;1</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count with a figure space', { 'index.html': listedPage('<p>3&numsp;maps</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count as a count', { 'index.html': listedPage('<p>Map count: 3</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count after an em dash', { 'index.html': listedPage('<p>Maps — 3</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count after an equals sign', { '_payload.json': '[{"t":1},"maps = 3"]' }, /_payload\.json: holds the score or map count of listed match 7/],
  ['the map count with an em dash', { 'index.html': listedPage('<p>a 3—map series</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count with a minus sign', { 'index.html': listedPage('<p>a 3−map series</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count across nested tags', { 'index.html': listedPage('<span><b>3</b></span> <span>maps</span>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count across list items', { 'index.html': listedPage('<li><span>3</span></li> <li>maps</li>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count across lines', { '_payload.json': '[{"t":1},"3\\n      maps"]' }, /_payload\.json: holds the score or map count of listed match 7/],
  ['the map count across lines in an inline script', { 'index.html': listedPage('<script type="application/json">["3\\n      maps"]</script>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count as markup in the payload', { '_payload.json': '[{"t":1},"\\u003Cb>3\\u003C/b> maps"]' }, /_payload\.json: holds the score or map count of listed match 7/],
  ['the map count as markup in an inline script', { 'index.html': listedPage('<script>window.x="<b>3</b> maps"</script>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count with a script escape', { 'index.html': listedPage('<script>window.x="3\\x20maps"</script>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count in a stylesheet\'s content', { 'index.html': listedPage('<style>.x::after{content:"3 maps"}</style>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score in a style attribute', { 'index.html': listedPage('<p style="--c:\'2-1\'">MOUZ</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score in a CSS file', { '_nuxt/entry.css': '.x::after{content:"2\\2d 1"}' }, /_nuxt\/entry\.css: holds the score or map count of listed match 7/],
  ['the map count between strings holding < and >', { '_payload.json': '[{"t":1},"I \\u003C3 CS","3 maps","a > b"]' }, /_payload\.json: holds the score or map count of listed match 7/],
  ['the score between script strings holding < and >', { 'index.html': listedPage('<script>window.x=["a <3","2-1","b >"]</script>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the map count in a style attribute as Vue writes it', { 'index.html': listedPage('<p style="--c:&quot;3 maps&quot;;">MOUZ</p>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the score escaped in CSS', { '_nuxt/entry.css': '.x::after{content:"2\\-1"}' }, /_nuxt\/entry\.css: holds the score or map count of listed match 7/],
  ['the score escaped in a script', { 'index.html': listedPage('<script>window.x="2\\-1"</script>') }, /index\.html: holds the score or map count of listed match 7/],
  ['the winner named on the page', { 'index.html': listedPage('<p>Winner: MOUZ</p>') }, /index\.html: holds the winner of listed match 7/],
  ['the winner in a sentence', { 'index.html': listedPage('<p>mouz won the decider</p>') }, /index\.html: holds the winner of listed match 7/],
  ['the winner by acronym', { 'index.html': listedPage('<p>NAVI beat them</p>') }, /index\.html: holds the winner of listed match 7/,
    { ...LISTED, matches: [{ ...LISTED.matches[0], teams: [{ id: 3240, name: 'MOUZ', acronym: null }, { id: 3216, name: 'Natus Vincere', acronym: 'NAVI' }], winnerId: 3216 }] }],
  ['the winner in a bundle\'s string', { '_nuxt/app.js': 'const t=`${a} — MOUZ won`' }, /_nuxt\/app\.js: holds the winner of listed match 7/],
  ['the map count in a bundle\'s string', { '_nuxt/app.js': 'x("went to \\x33 maps")' }, /_nuxt\/app\.js: holds the score or map count of listed match 7/],
  ['the winner key in a bundle', { '_nuxt/app.js': 'window.m={winner:"MOUZ"}' }, /_nuxt\/app\.js: holds a match result field \(winner:\)/],
  ['the score as values in a bundle', { '_nuxt/app.js': 'window.m={score:[2,1]}' }, /_nuxt\/app\.js: holds the score or map count of listed match 7/],
  ['the map count as a value in a bundle', { '_nuxt/app.js': 'window.m={maps:3}' }, /_nuxt\/app\.js: holds the score or map count of listed match 7/],
  ['a listed match the data lacks', { 'index.html': listedPage('') }, /the watch list holds match 8, which the matches data lacks/, { ...LISTED, entries: [...LISTED.entries, { ...LISTED.entries[0], matchId: 8 }] }],
  ['a team in its side\'s closed part', { 'index.html': listedPage('', card('M MOUZ', 'NV Natus Vincere').replace('? Team hidden (reveal the first team)', '? MOUZ')) }, /index\.html: names MOUZ before the click/],
  ['a side open before the click', { 'index.html': listedPage('', card('M MOUZ', 'NV Natus Vincere', ' open')) }, /index\.html: a team's side is open before the click/],
  ['a side open before the click, its attribute in capitals', { 'index.html': listedPage('', card('M MOUZ', 'NV Natus Vincere', ' OPEN')) }, /index\.html: a team's side is open before the click/],
  ['a side open before the click, written as open=""', { 'index.html': listedPage('', card('M MOUZ', 'NV Natus Vincere', ' open=""')) }, /index\.html: a team's side is open before the click/],
  ['a side that reveals both teams, its card linking the video another way', { 'index.html': listedPage('', card('MOUZ vs Natus Vincere').replace('https://www.youtube.com/watch?v=v7', 'https://youtu.be/v7')) }, /index\.html: 2 of 2 team sides sit in no card/],
  ['a side outside any card', { 'index.html': listedPage('', card().replace('<li class="card top" data-v-1>', '<li class="match">')) }, /index\.html: 2 of 2 team sides sit in no card/],
  ['a card with one side', { 'index.html': listedPage('', card().replace(/<details class="side side-1"[\s\S]*?<\/details>/, '')) }, /index\.html: the card of IEM Beijing 2026, Playoffs · Semifinal 1 has 1 team sides, not 2/],
  ['a side that reveals both teams', { 'index.html': listedPage('', card('MOUZ vs Natus Vincere')) }, /index\.html: a side of IEM Beijing 2026, Playoffs · Semifinal 1 reveals Natus Vincere and MOUZ, not only MOUZ/],
  ['the sides swapped', { 'watch.html': listedPage('', card('NV Natus Vincere', 'M MOUZ')) }, /watch\.html: a side of .* reveals Natus Vincere, not only MOUZ/],
  ['a side that reveals no team', { 'index.html': listedPage('', card('M MOUZ', 'NV')) }, /index\.html: a side of .* reveals no team, not only Natus Vincere/],
  ['a team in a disclosure whose class only starts with side', { 'index.html': listedPage('<details class="side-note"><summary>Note</summary>MOUZ</details>') }, /index\.html: names MOUZ before the click/],
  ['a team in the VOD link\'s name', { 'index.html': listedPage('<a aria-label="Watch VOD: MOUZ vs Natus Vincere" href="#">VOD</a>') }, /index\.html: names Natus Vincere before the click/],
  ['a team in a tooltip', { 'index.html': listedPage('<span title="Team hidden: MOUZ">?</span>') }, /index\.html: names MOUZ before the click/],
  ['a team on /watch', { 'watch.html': listedPage('<p>Natus Vincere</p>') }, /watch\.html: names Natus Vincere before the click/],
  ['a team in a side that is not a team\'s disclosure', { 'index.html': listedPage('<details><summary>Details</summary>MOUZ</details>') }, /index\.html: names MOUZ before the click/],
  ['a team\'s crest in its side\'s closed part', { 'index.html': listedPage('', card('<img src="/art/crests/mouz.svg" alt=""> MOUZ').replace('? Team hidden (reveal the first team)', '<img src="/art/crests/mouz.svg" alt=""> Team hidden (reveal the first team)')) }, /index\.html: shows MOUZ's crest before the click/],
  ['a crest preloaded outside its side', { 'watch.html': listedPage('<link rel="preload" as="image" href="https://www.pcesports.com/art/crests/navi.svg">') }, /watch\.html: shows Natus Vincere's crest before the click/],
  ['a crest as a style\'s image', { 'index.html': listedPage('<span style="background:url(&#x2F;art&#x2F;crests&#x2F;mouz.svg)"></span>') }, /index\.html: shows MOUZ's crest before the click/],
  ['a crest by a relative address', { 'index.html': listedPage('', card().replace('? Team hidden (reveal the first team)', '<img src="art/crests/mouz.svg" alt=""> Team hidden (reveal the first team)')) }, /index\.html: shows MOUZ's crest before the click/],
  ['a crest by a percent-encoded address', { 'index.html': listedPage('<img src="/art/crests/%6douz.svg" alt="">') }, /index\.html: shows MOUZ's crest before the click/],
  ['a crest by a backslashed address', { 'index.html': listedPage('<img src="\\art\\crests\\navi.svg" alt="">') }, /index\.html: shows Natus Vincere's crest before the click/],
  ['a crest in the page\'s style block', { 'index.html': listedPage('<style>.side-closed{background:url(/art/crests/mouz.svg)}</style>') }, /index\.html: shows MOUZ's crest before the click/],
  ['a crest by a CSS escape', { 'index.html': listedPage('<style>.side-closed{background:url(/art\\2f crests\\2f mouz.svg)}</style>') }, /index\.html: shows MOUZ's crest before the click/],
  ['a crest in a stylesheet', { '_nuxt/entry.css': '.side-closed .crest{background:url(../art/crests/navi.svg)}' }, /_nuxt\/entry\.css: shows Natus Vincere's crest/],
  ['the crests swapped', { 'index.html': listedPage('', card('<img src="/art/crests/navi.svg" alt=""> MOUZ', '<img src="/art/crests/mouz.svg" alt=""> Natus Vincere')) }, /index\.html: a side of .* shows Natus Vincere's crest, not MOUZ's/],
  ['the map lengths field in the HTML', { 'index.html': listedPage('<script>window.x={"mapSeconds":[]}</script>') }, /holds a match result field \("mapSeconds":\)/],
];

for (const [what, change, expected, data = LISTED] of spoiled) {
  test(`a build with ${what} fails`, () => {
    const problems = build(change, data);
    assert.ok(problems.some((problem) => expected.test(problem)), problems.join('\n') || 'no problem found');
  });
}

test('the check reads the data the build was made from, and nothing without it', () => {
  const root = mkdtempSync(join(tmpdir(), 'pce-build-data-'));
  try {
    assert.deepEqual(buildData(root), { matches: [], entries: [], replays: [] });
    const links = { vods: [{ matchId: 7, videoId: 'v7', channelId: 'c' }], highlights: [{ matchId: 7, videoId: 'h7', channelId: 'c' }, { matchId: 8, videoId: 'h8', channelId: 'c' }] };
    for (const [path, body] of [[MATCHES_FILE, { matches: LISTED.matches }], [WATCH_FILE, { entries: LISTED.entries }], [VODS_FILE, links]]) {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(join(root, path), JSON.stringify(body));
    }
    assert.deepEqual(buildData(root), { ...LISTED, replays: [{ matchId: 7 }, { matchId: 8 }] });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a side may show its own team\'s crest, and any crest no listed team has', () => {
  const crested = card('<img src="/art/crests/mouz.svg" alt=""> MOUZ', '<img src="/art/crests/navi.svg" alt=""> Natus Vincere');
  assert.deepEqual(build({ 'index.html': listedPage('<img src="/art/crests/faze.svg" alt="">', crested) }, LISTED), []);
});

test('the word "open" in a side\'s other attributes is no open side', () => {
  const titled = card().replace('<details class="side side-0" data-v-2', '<details class="side side-0" data-v-2 title="tap to open it"');
  assert.deepEqual(build({ 'index.html': listedPage('', titled) }, LISTED), []);
});

test('a card offering both cuts is read by either link: its official highlights come first, in a disclosure of their own', () => {
  const menu = '<details class="vod-menu"><summary class="vod" aria-label="Watch VOD: IEM Beijing 2026, Playoffs · Semifinal 1, Mon 2 Nov, official highlights or full match">Watch VOD</summary>'
    + '<div class="vod-options"><a class="vod-option" href="https://www.youtube.com/watch?v=h7">Official highlights ↗</a><a class="vod-option" href="https://www.youtube.com/watch?v=v7">Full match ↗</a></div></details>';
  const both = card().replace(/<a aria-label="Watch VOD[\s\S]*?<\/a>/, menu);
  const data = { ...LISTED, entries: [{ ...LISTED.entries[0], highlightId: 'h7' }] };
  assert.deepEqual(build({ 'index.html': listedPage('', both) }, data), []);
  // A highlights link the data doesn't hold ties the card to no match
  assert.ok(build({ 'index.html': listedPage('', both) }, LISTED).some((problem) => /2 of 2 team sides sit in no card/.test(problem)));
});

test('the generated recap page is checked for a team name outside its disclosure', () => {
  const recap = { event: { id: 12, name: 'Cologne Major', teams: ['FURIA'] }, rows: [{ movement: '#11 -> #5, +81 points' }] };
  const body = '<details class="recap-disclosure" data-nosnippet><summary>Show</summary>FURIA</details>';
  const problems = build({ 'recaps/12.html': page({ path: '/recaps/12', body: body + '<p>FURIA</p>' }) }, { matches: [], entries: [], recaps: [recap] });
  assert.ok(problems.includes('recaps/12.html: names FURIA outside the closed recap'));
  assert.ok(problems.includes('watch.html: missing link to newest recap /recaps/12'));
  assert.ok(problems.includes('index.html: missing link to newest recap /recaps/12'));
  assert.ok(problems.includes('recaps/12.html: "Valve Regional Standings (event data: HLTV.org)" is not in its HTML'));
  assert.ok(problems.includes('recaps/12.html: "Global VRS change of" is not in its HTML'));
});

const numberedRecap = (name, previewName, leaked = '') => {
  const path = '/recaps/12';
  const recap = { event: { id: 12, name, teams: ['FURIA'] }, rows: [{ movement: '#2 -> #5, +81 points' }] };
  const title = `${name.replaceAll('&', '&amp;')} VRS recap`;
  const description = `Global VRS change of ${previewName} teams`;
  const body = `<h1>${title}</h1><p>${description}</p>`
    + `<details class="recap-disclosure" data-nosnippet><summary>Show results of ${previewName}</summary>FURIA #2 -&gt; #5, +81 points</details>`
    + '<p>Valve Regional Standings (event data: HLTV.org)</p>' + leaked;
  const watch = page({ path: '/watch', body: `<h2>What should I watch?</h2><a href="${path}">Recap</a>` });
  const sitemap = ['/watch', '/privacy', ...GUIDE_PAGES.map((guide) => guide.path), path].map((p) => `<url><loc>${SITE}${p}</loc></url>`).join('');
  return build({
    'index.html': watch, 'watch.html': watch, 'sitemap.xml': `<urlset>${sitemap}</urlset>`,
    'recaps/12.html': page({ title, path, body }).replaceAll('About it', description),
  }, { matches: [], entries: [], recaps: [recap] });
};

test('a recap can show an event number in the title, heading, summary and metadata', () => {
  assert.deepEqual(numberedRecap('FISSURE PLAYGROUND #2 2026', 'FISSURE PLAYGROUND #2 2026'), []);
});

test('a recap can show points in the full and shortened versions of an event name', () => {
  assert.deepEqual(numberedRecap('IEM A & B 81 points Major 2026', 'A &amp; B 81 points Major'), []);
});

for (const leak of ['<p>Rank #2</p>', '<div aria-label="+81 points"></div>']) {
  test(`a numbered recap still rejects a leaked figure in ${leak}`, () => {
    assert.deepEqual(numberedRecap('IEM Series #2 81 points Major 2026', 'Series #2 81 points Major', leak), [
      'recaps/12.html: a Valve rank or point figure is outside the closed recap',
    ]);
  });
}

test('Watch renders each event with its availability inside a closed disclosure', () => {
  const notices = [{ id: 12, name: 'Cologne', reason: 'open' }];
  const summary = '<summary>Event recap availability</summary>';
  const list = '<ul><li><strong>Cologne</strong> · Event completion has not been confirmed.</li></ul>';
  const watch = (details) => page({ path: '/watch', body: '<h2>What should I watch?</h2>' + details });
  const errors = build({
    'index.html': watch('<details open>' + summary + list + '</details>'),
    'watch.html': watch('<details>' + summary + list.replace('Event completion has not been confirmed.', 'open') + '</details>'),
  }, { matches: [], entries: [], notices });
  assert.ok(errors.includes('index.html: missing closed event availability disclosure'));
  assert.ok(errors.includes('watch.html: missing availability for Cologne'));
});
