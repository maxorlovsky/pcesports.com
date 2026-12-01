// Checks a static build (`npm run generate` writes .output/public) before it ships: run by `npm run check:build`,
// by the deploy before the site's link moves (tools/deploy/deploy.mjs), and in CI.
//   node tools/check-build.mjs <dir>
// Each page must carry its content in the HTML itself (readable with JavaScript off) and its SEO tags; the sitemap
// must list exactly the indexable pages, at the canonical host; nothing of the old site may come back; no page's HTML
// may load Google's analytics tag, which waits for the visitor's "Accept"; no result of a match the Watch page lists
// (score, winner, map count) may be anywhere in it (AGENTS.md, "No spoilers"); and the Watch page may name a listed
// match's team, by its name or its crest, only inside that team's own closed disclosure.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tokenizer } from 'acorn';
import { decodeHTML } from 'entities';
import { loadGuides, textOf } from '../app/domains/guides/index.ts';
import { availability, loadArchive, recapEventName, recapPath, valveName } from '../app/domains/recaps/index.ts';
import { crestOf } from '../app/domains/watch/index.ts';
import { MATCHES_FILE, VODS_FILE, WATCH_FILE } from './data-job/job.mjs';

const ROOT = resolve(import.meta.dirname, '..');

const SITE_URL = 'https://www.pcesports.com';

/** The guides' pages: the list, with every guide's title, and each guide, with every block of its body. */
export function guidePages(root = ROOT) {
  const guides = loadGuides(root);
  const texts = (blocks) => blocks.flatMap((block) => ('items' in block ? block.items : [block.inlines]).map(textOf));
  return [
    { file: 'guides.html', path: '/guides', text: guides.map((guide) => guide.title) },
    ...guides.map((guide) => ({ file: `guides/${guide.slug}.html`, path: `/guides/${guide.slug}`, text: texts(guide.blocks) })),
  ];
}

/**
 * Each page the build must have: its file, its path, and the text (one or several) its HTML must hold without
 * JavaScript. A `noindex` page stays out of the sitemap and search results, with no canonical URL.
 */
export const PAGES = [
  // `/` shows the Watch page, whose one address is `/watch`
  { file: 'index.html', path: '/watch', text: 'What should I watch?' },
  { file: 'watch.html', path: '/watch', text: 'What should I watch?' },
  // Each visitor's own saved list, from their browser: nothing in it for a search engine
  { file: 'watch/saved.html', path: '/watch/saved', noindex: true, text: 'Saved replays' },
  { file: 'privacy.html', path: '/privacy', text: 'What we collect' },
  { file: '404.html', path: null, text: 'This page is not here' },
  ...guidePages(),
];
/** The files of the Watch page (`/watch`, and `/` that shows it) and its Saved view, whose teams wait for a tap. */
const WATCH_PAGES = PAGES.filter((page) => page.path === '/watch' || page.path?.startsWith('/watch/')).map((page) => page.file);

const hasClass = (attributes, name) => new RegExp(`\\sclass="(?:[^"]*\\s)?${name}(?:\\s[^"]*)?"`).test(attributes);
/** An `open` attribute, not the word in another attribute's value. */
const isOpen = (attributes) => /\sopen(?:[\s=]|$)/i.test(attributes.replace(/"[^"]*"|'[^']*'/g, '""'));
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A `<details class="side">` and its parts: what its `<summary>` shows, and the hidden part after it. */
const SIDE = /<details\b([^>]*)>((?:(?!<\/details>)[\s\S])*?<\/summary>)?([\s\S]*?)<\/details>/g;

/**
 * The listed teams `html` names, as text or in the attributes a reader or a screen reader gets, longest names first,
 * so "Team Falcons" doesn't count "Falcons" as well. Names match whole and in their own case: a word of the page's copy
 * that a team's name contains doesn't count.
 */
function teamsIn(html, names) {
  let text = decode(`${html.replace(/<[^>]+>/g, ' ')} ${[...html.matchAll(TEXT_ATTRIBUTES)].map((match) => match[3]).join(' ')}`);
  const found = [];
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, 'gu');
    if (!pattern.test(text)) continue;
    found.push(name);
    text = text.replace(pattern, ' ');
  }
  return found;
}

/**
 * Text as an address in it reaches the server, reduced to letters, digits and dots: HTML entities and percent-encoding
 * written out, and CSS escapes too when `css` (a URL reads a backslash as a slash, CSS as an escape), any separator
 * dropped, so `/art/crests/mouz.svg`, `art/crests/%6douz.svg` and `art\\2f crests\\2f mouz.svg` all read
 * `artcrestsmouz.svg`.
 */
const addressKey = (text, css) => {
  const plain = decodeHTML(text).replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  const unescaped = css ? plain.replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex) => String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff))) : plain;
  return unescaped.toLowerCase().replace(/[^a-z0-9.]/g, '');
};

/**
 * The listed teams' crests, each by its file's key (`crestsmouz.svg`, whatever the address around it) with the listed
 * names it shows: a crest tells the team as its name does. `crestSrc` gives a team's crest as the page finds it.
 */
export function listedCrests(entries, crestSrc = (team) => crestOf(team)?.src) {
  const crests = new Map();
  for (const name of new Set(entries.flatMap((entry) => entry.teams ?? []))) {
    const src = crestSrc(name);
    if (!src) continue;
    const key = addressKey(src.replace(/^.*?(?=crests\/)/, ''), false);
    crests.set(key, [...(crests.get(key) ?? []), name]);
  }
  return crests;
}

/** The listed crests `text` refers to, anywhere and however written (an image, a preload, a style's url()). */
function crestsIn(text, crests) {
  const keys = [addressKey(text, false), addressKey(text, true)];
  return [...crests].filter(([file]) => keys.some((key) => key.includes(file))).map(([, teams]) => teams);
}

/**
 * What a Watch page shows of the listed teams before the click, as problems: a team's side open from the start, a team
 * named or its crest shown anywhere but in a closed side's hidden part (what follows its `<summary>`), and a side whose
 * hidden part shows anything but its own team, by name or crest (its card's match, read from the card's first VOD link, first
 * team on the first side). A side the check can't tie to a listed match's card is a problem too, so a change to the
 * card's markup can't turn the check off. Scripts and styles are left out: the payload carries the names for the tap,
 * as the page's HTML does; a style block counts for crests, which a stylesheet can show. The build's CSS files are
 * read for crests too (`checkBuild`).
 */
export function revealProblems(html, entries, crests = listedCrests(entries), recap) {
  const names = [...new Set(entries.flatMap((entry) => entry.teams ?? []))];
  // A card links its full match, and its official highlights too when it offers both: either tells its match.
  const byVideo = new Map(entries.flatMap((entry) => [[entry.videoId, entry], ...(entry.highlightId ? [[entry.highlightId, entry]] : [])]));
  const page = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ');
  const problems = [];
  if (recap) {
    const disclosures = [...page.matchAll(SIDE)].filter((m) => hasClass(m[1], 'recap-disclosure'));
    if (disclosures.length !== 1 || isOpen(disclosures[0][1]) || !disclosures[0][2]) return ['recap needs one closed disclosure with a summary'];
    const [full, attributes, summary] = disclosures[0];
    const shown = page.replace(full, `<details${attributes}>${summary}</details>`);
    for (const name of teamsIn(shown, [...new Set([...names, ...recap.event.teams, ...recap.event.teams.map(valveName)])])) problems.push(`names ${name} outside the closed recap`);
    if (/\/details\/\d{4}_\d{2}_\d{2}\//i.test(decodeHTML(shown))) problems.push('a Valve roster link is outside the closed recap');
    // A numeric hex theme color is browser chrome, not a displayed rank.
    const markup = shown.replace(/<meta\b[^>]*\bname=["']theme-color["'][^>]*>/gi, ' ');
    const preview = decodeHTML(markup.replace(/<[^>]+>/g, ' ') + ' ' + [...markup.matchAll(TEXT_ATTRIBUTES)].map((m) => m[3]).join(' '));
    const name = recap.event.name;
    let textWithoutEventNames = [preview];
    if (typeof name === 'string' && name) {
      const eventNames = [name, recapEventName(name)].map(escapeRegExp).join('|');
      textWithoutEventNames = preview.split(new RegExp(`(?<![\\p{L}\\p{N}])(?:${eventNames})(?![\\p{L}\\p{N}])`, 'u'));
    }
    if (textWithoutEventNames.some((text) => /#\s*\d+\b|[+-]?\d+\s+points?\b/i.test(text))) problems.push('a Valve rank or point figure is outside the closed recap');
    const recapCrests = listedCrests([...entries, { teams: recap.event.teams }]);
    for (const teams of crestsIn(shown, recapCrests)) problems.push(`shows ${teams.join(' / ')}'s crest outside the closed recap`);
    return problems;
  }
  if ([...page.matchAll(SIDE)].some((side) => hasClass(side[1], 'side') && isOpen(side[1]))) problems.push('a team\'s side is open before the click');
  const shown = page.replace(SIDE, (side, attributes, summary = '') => (hasClass(attributes, 'side') && !isOpen(attributes) ? `<details${attributes}>${summary}</details>` : side));
  for (const team of teamsIn(shown, names)) problems.push(`names ${team} before the click, outside its own closed side`);
  const styles = [...html.matchAll(/<style[\s\S]*?<\/style>/g)].map((match) => match[0]).join(' ');
  for (const teams of crestsIn(`${shown} ${styles}`, crests)) problems.push(`shows ${teams.join(' / ')}'s crest before the click, outside its own closed side`);
  const allSides = [...page.matchAll(SIDE)].filter((side) => hasClass(side[1], 'side')).length;
  let checked = 0;
  for (const card of page.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)) {
    if (!hasClass(card[1], 'card')) continue;
    const entry = byVideo.get(card[2].match(/[?&;]v=([\w-]+)/)?.[1]);
    if (!entry) continue;
    const sides = [...card[2].matchAll(SIDE)].filter((side) => hasClass(side[1], 'side'));
    checked += sides.length;
    if (sides.length !== entry.teams.length) problems.push(`the card of ${entry.event}, ${entry.stage} has ${sides.length} team sides, not ${entry.teams.length}`);
    sides.forEach((side, index) => {
      const own = entry.teams[index];
      const revealed = teamsIn(side[3], names);
      if (revealed.length !== 1 || revealed[0] !== own) problems.push(`a side of ${entry.event}, ${entry.stage} reveals ${revealed.join(' and ') || 'no team'}, not only ${own}`);
      for (const teams of crestsIn(side[3], crests)) {
        if (!teams.includes(own)) problems.push(`a side of ${entry.event}, ${entry.stage} shows ${teams.join(' / ')}'s crest, not ${own}'s`);
      }
    });
  }
  if (checked < allSides) problems.push(`${allSides - checked} of ${allSides} team sides sit in no card (li.card with its VOD link) of a listed match: the check can't tell whose they are`);
  return problems;
}

/** What the old site had and the new one must not: the deleted Twitter account, the LoL background, the icon font. */
const BANNED = [/(twitter|x)\.com\/pcesports/i, /icomoon/i, /bg\.jpg/i, /fonts\.googleapis\.com/i];
/**
 * Google's analytics tag, which only the visitor's "Accept" may load (the `site` domain's script): a page whose HTML
 * names it would load it, or reach Google, before any choice.
 */
const GOOGLE_TAG = /googletagmanager\.com|google-analytics\.com|\bgtag\(/i;

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

/**
 * A built file as the spoiler check reads it:
 * - `data`: what may carry a match's record: a JSON file, and every script a page holds inline (Nuxt's payload, as
 *   JSON or as `window.__NUXT__ = {…}`);
 * - `code`: a script bundle, which holds unrelated keys and numbers of its own, read for result keys and a listed
 *   match's own `score: [2, 1]` or `maps: 3`;
 * - `values`: the attributes that carry values for a script (`data-*`, `value`), read for ids and lengths;
 * - `text`: all a reader, a screen reader or a script can put on a page (the page's text and comments, its text-bearing
 *   attributes, the data's strings and a bundle's, with any markup in them, the text a stylesheet's `content` shows),
 *   read for a score, a map count or the winner.
 */
function parts(name, content) {
  if (name.endsWith('.json')) return { data: content, code: '', values: [], text: decode(readData(content)) };
  if (name.endsWith('.js')) return { data: '', code: content, values: [], text: decode(withMarkupDropped(stringsOf(content))) };
  if (name.endsWith('.css')) return { data: '', code: '', values: [], text: decode(shownByStyles(content)) };
  const data = [...content.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]).join('\n');
  // A style attribute's value reaches the CSS parser with its entities decoded (Vue writes a bound style's quotes so)
  const styles = [...content.matchAll(/<style[^>]*>([\s\S]*?)<\/style>|\sstyle\s*=\s*(["'])([\s\S]*?)\2/g)].map((match) => match[1] ?? decodeHTML(match[3]));
  const markup = content.replace(/<(script|style)[\s\S]*?<\/\1>/g, '');
  const attributes = [...markup.matchAll(TEXT_ATTRIBUTES)];
  const values = attributes.filter((match) => /^(data-|value$)/.test(match[1])).map((match) => match[3]);
  const comments = [...markup.matchAll(/<!--([\s\S]*?)-->/g)].map((match) => match[1]);
  const text = [markup.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' '), ...comments, ...attributes.map((match) => match[3]), readData(data), ...styles.map(shownByStyles)];
  return { data, code: '', values, text: decode(text.join(' ')) };
}

function attr(html, pattern) {
  return html.match(pattern)?.[1];
}

/**
 * A match's result fields, as an object key: the record must never ship. In data (JSON, a page's inline scripts) every
 * field; in a bundle only the names no library uses (Vue's router has a `score`). A page's prose ("The result: …") is
 * neither.
 */
const RESULT_KEY = /["']?\b(winnerId|winner_id|winner|score|results?|mapSeconds|maps|games|forfeit)\b["']?\s*:/;
const RESULT_KEY_IN_CODE = /["']?\b(winnerId|winner_id|winner|mapSeconds)\b["']?\s*:/;
/** The attributes that carry text or data a reader, a screen reader or a script gets; never SVG geometry or classes. */
const TEXT_ATTRIBUTES = /\s(aria-[\w-]+|data-[\w-]+|title|alt|content|value|placeholder|label|href)\s*=\s*(["'])([\s\S]*?)\2/g;
/** Between a score's two numbers, entities decoded: "2-1", "2 – 1", "2 — 1", "2 − 1", "2:1", "2 to 1". */
const SCORE_SEPARATOR = '\\s*[-‐‑–—−:]\\s*|\\s+to\\s+';
/**
 * Text as a browser shows it: character references written out (`&#45;`, `&#150;`, `&nbsp`, `&thinsp;`) and every run
 * of white space one space, as the tags each turned into one leave it ("<b>3</b> <span>maps</span>").
 */
const decode = (text) => decodeHTML(text).replace(/\s+/g, ' ');

/**
 * Data's strings as they would show: their escapes written out (JSON's `\n`, `\u002F`, a script's `\x20`, `\-`), as
 * they are and again with any markup in them dropped ("<b>3</b> maps"). Dropping markup from the whole blob would let
 * a "<3" in one string and a ">" in a later one hide all between them, so the text keeps both.
 */
function readData(data) {
  const text = data
    .replace(/\\u([\da-f]{4})|\\x([\da-f]{2})/gi, (escape, u, x) => String.fromCharCode(Number.parseInt(u ?? x, 16)))
    .replace(/\\[nrtfbv]/g, ' ')
    .replace(/\\([\s\S])/g, '$1');
  return withMarkupDropped(text);
}

/** Text as it is and again with any markup in it dropped ("<b>3</b> maps"). */
const withMarkupDropped = (text) => `${text} ${text.replace(/<[^>]+>/g, ' ')}`;

/**
 * A script bundle's strings and template literals, their escapes written out: the text it can put on a page (its code
 * holds digits of its own). A bundle that doesn't tokenize is read whole, which fails safe.
 */
function stringsOf(script) {
  try {
    return [...tokenizer(script, { ecmaVersion: 'latest', sourceType: 'module' })]
      .filter((token) => token.type.label === 'string' || token.type.label === 'template')
      .map((token) => token.value ?? '').join('\n');
  } catch {
    return script;
  }
}

/**
 * The text a stylesheet shows: its strings (`::after { content: "…" }`, custom properties'), with CSS's escapes
 * written out: a hex one (`\2d `), a backslash before a line break (the string goes on), one before any other character.
 */
function shownByStyles(css) {
  return [...css.matchAll(/(["'])((?:\\[\s\S]|(?!\1)[^\\])*)\1/g)].map((match) => match[2]
    .replace(/\\\r?\n/g, '')
    .replace(/\\([\da-f]{1,6})\s?|\\([\s\S])/gi, (escape, hex, other) => {
      if (other !== undefined) return other;
      const code = Number.parseInt(hex, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })).join(' ');
}

/**
 * The data a build was made from: the data job's matches, the watch list, and the matches with a linked video, whose
 * links the Saved view carries (none: a build without data).
 */
export function buildData(root = ROOT) {
  const read = (path, key) => {
    const file = join(root, path);
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8'))[key] ?? [] : [];
  };
  const replays = [...new Set([...read(VODS_FILE, 'vods'), ...read(VODS_FILE, 'highlights')].map((link) => link.matchId))].map((matchId) => ({ matchId }));
  const { recaps, notices = [] } = loadArchive(root);
  return { ...(notices.length ? { notices } : {}), ...(recaps.length ? { recaps } : {}), matches: read(MATCHES_FILE, 'matches'), entries: read(WATCH_FILE, 'entries'), replays };
}

/**
 * The results of the listed matches, as they could leak: each winner's team id and each map's length (as values in
 * data or attributes), each series score or map count as text ("2-1", "1 to 2", "3 maps", "Maps: 3") or in a bundle's
 * code (`score: [2, 1]`, `maps: 3`), and the winner by name ("Winner: MOUZ", "MOUZ won"). A listed match with no record
 * is a problem of its own: the check can't know its result.
 *
 * It looks for the record's fields, ids and lengths only in data (JSON, inline scripts) and `data-*`/`value`
 * attributes, and for a score, a map count or the winner, in upper or lower case, in all the text a page, its data, its
 * styles and its scripts' strings put on it, decoded as a browser shows it. It can't read a sentence ("the second team
 * went through", "three maps", "Maps in this series: 3"), an unquoted attribute, an `iframe`'s `srcdoc`, or invisible
 * characters between the digits. The page's own guarantee is what it is given: only the shown fields.
 *
 * The matches with a linked video (`replays`) are checked too: the Saved view carries their links, by match id. One
 * the matches data lacks ships nothing (`replayLinks` leaves it out), so it is no problem.
 */
function spoilers({ matches, entries, replays = [] }) {
  const byId = new Map(matches.map((match) => [match.id, match]));
  const missing = entries.filter((entry) => !byId.has(entry.matchId)).map((entry) => entry.matchId);
  const ids = new Set([...entries, ...replays].map((entry) => entry.matchId));
  const leaks = [...ids].map((id) => byId.get(id)).filter(Boolean).map((match) => {
    const [a, b] = match.score ?? [];
    // From 1000: team ids start above it, a real map lasts longer, and a payload's own indexes stay below it.
    const numbers = [match.winnerId, ...(match.mapSeconds ?? [])].filter((value) => Number.isInteger(value) && value >= 1000);
    const scores = a === undefined ? [] : [`${a}(?:${SCORE_SEPARATOR})${b}`, `${b}(?:${SCORE_SEPARATOR})${a}`];
    const maps = match.mapSeconds?.length ?? 0;
    // The count however it is worded: its number within a few characters of "map", either side ("3 maps", "3—mapper",
    // "Maps: 3", "Map count = 3", "map 3"). Fails safe: "Best of 3 maps" on a match that went to 3 stops the build too.
    if (maps) scores.push(`${maps}\\W{0,3}maps?\\w*`, `maps?\\b\\D{0,15}${maps}`);
    const list = numbers.join('|');
    const winner = (match.teams ?? []).find((team) => team.id === match.winnerId);
    const names = [winner?.name, winner?.acronym].filter(Boolean).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const named = `(?:${names.join('|')})`;
    const values = [...(a === undefined ? [] : [`scores?["']?\\s*:\\s*\\[\\s*${a}\\s*,\\s*${b}\\s*\\]`]), ...(maps ? [`maps\\w*["']?\\s*:\\s*${maps}(?![\\d.])`] : [])];
    return {
      match: `match ${match.id}`,
      // As a serialised value (`,3216,`, `[3216]`, `:"3216"}`, `w=3216`, `f(3216)`).
      number: numbers.length ? new RegExp(`(?<=[:,[=(]\\s*"?)(${list})(?="?(?:\\s*[,\\]});]|\\s|$))`) : null,
      // A value attribute's value, whole or as one of its words (`data-w="3240"`), but not inside a date or an id.
      inAttribute: numbers.length ? new RegExp(`(?<![\\w.:-])(${list})(?![\\w.:-])`) : null,
      // Not inside a word, a number, a date or a time ("12-1", "2-10", "10:2-1", "1.2-1", "2-1:30"), but next to a
      // full stop or a colon ("won 2-1.", "Score:2-1").
      score: scores.length ? new RegExp(`(?<![\\w‐‑–—−-]|\\d[.:])(${scores.join('|')})(?![\\w‐‑–—−-]|[.:]\\d)`, 'i') : null,
      // The winner by name, next to a word that says so.
      winner: names.length ? new RegExp(`(?<!\\w)(?:winners?\\W{0,3}${named}|${named}\\W{0,3}(?:won|wins|beat|beats|defeated|advances?))(?!\\w)`, 'i') : null,
      // In a bundle's code, this match's own score or map count as values.
      code: values.length ? new RegExp(`\\b(?:${values.join('|')})`) : null,
    };
  });
  return { leaks, missing };
}

function plainText(html) {
  return decodeHTML(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

export function checkBuild(dir, { data = buildData() } = {}) {
  const problems = [];
  const problem = (message) => problems.push(message);
  if (!existsSync(dir)) return [`${dir} does not exist: run npm run generate first`];

  const recapPages = (data.recaps ?? []).map((recap) => {
    const path = recapPath(recap.event.id);
    return { path, file: path.slice(1) + '.html', recap, text: [...(recap.rows.length ? ['Global VRS change of'] : ['Recap availability', availability[recap.unavailable ?? 'missing']]), 'Valve Regional Standings (event data: HLTV.org)', ...recap.rows.map((r) => r.movement)] };
  });
  const latestRecap = recapPages.find((p) => p.recap.rows.length);
  const pages = [...PAGES, ...recapPages];
  for (const { file, path, noindex, text, recap } of pages) {
    const where = join(dir, file);
    if (!existsSync(where)) {
      problem(`${file} is missing`);
      continue;
    }
    const html = readFileSync(where, 'utf8');
    if (path === '/watch' && latestRecap && ![...html.matchAll(/<a\b[^>]*\shref="([^"]+)"/gi)].some((m) => m[1] === latestRecap.path)) {
      problem(`${file}: missing link to newest recap ${latestRecap.path}`);
    }
    if (path === '/watch' && data.notices?.length) {
      const body = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
      const disclosure = [...body.matchAll(SIDE)].find((m) => plainText(m[2] ?? '') === 'Event recap availability');
      if (!disclosure || isOpen(disclosure[1])) problem(`${file}: missing closed event availability disclosure`);
      else {
        const items = [...disclosure[3].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => plainText(m[1]));
        for (const { name, reason } of data.notices) {
          if (!items.includes(`${name} · ${availability[reason]}`)) problem(`${file}: missing availability for ${name}`);
        }
      }
    }
    const title = attr(html, /<title>([^<]+)<\/title>/);
    if (!title) problem(`${file}: no <title>`);
    if (!attr(html, /<meta name="description" content="([^"]+)"/)) problem(`${file}: no meta description`);
    // The content is in the HTML, not built by a script: what a reader with JavaScript off and a crawler see
    // White space as a browser shows it: one space for each run, as the markup around a link or a list leaves it
    const visible = decodeHTML(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ');
    for (const sentence of [text].flat()) if (!visible.includes(sentence.replace(/\s+/g, ' '))) problem(`${file}: "${sentence}" is not in its HTML`);
    for (const property of ['og:title', 'og:description', 'og:image', 'og:type']) {
      if (!attr(html, new RegExp(`<meta property="${property}" content="([^"]+)"`))) problem(`${file}: no ${property}`);
    }
    const canonical = attr(html, /<link rel="canonical" href="([^"]+)"/);
    if (path && !noindex) {
      const expected = `${SITE_URL}${path}`;
      if (canonical !== expected) problem(`${file}: canonical is ${canonical ?? 'missing'}, expected ${expected}`);
      if (attr(html, /<meta property="og:url" content="([^"]+)"/) !== expected) problem(`${file}: og:url is not ${expected}`);
      if (/<meta name="robots" content="[^"]*noindex/.test(html)) problem(`${file}: noindex on an indexable page`);
      if (recap) for (const message of revealProblems(html, data.entries, undefined, recap)) problem(`${file}: ${message}`);
      if (WATCH_PAGES.includes(file)) {
        for (const message of revealProblems(html, data.entries)) problem(`${file}: ${message}`);
      }
    } else {
      const what = path ? 'the page' : 'the 404 page';
      if (canonical) problem(`${file}: ${what} has a canonical URL`);
      if (!/<meta name="robots" content="noindex"/.test(html)) problem(`${file}: ${what} is not noindex`);
      if (path && WATCH_PAGES.includes(file)) {
        for (const message of revealProblems(html, data.entries)) problem(`${file}: ${message}`);
      }
    }
  }

  const sitemapFile = join(dir, 'sitemap.xml');
  if (!existsSync(sitemapFile)) problem('sitemap.xml is missing');
  else {
    const listed = [...readFileSync(sitemapFile, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]).sort();
    const expected = [...new Set(pages.filter((page) => page.path && !page.noindex).map((page) => `${SITE_URL}${page.path}`))].sort();
    if (JSON.stringify(listed) !== JSON.stringify(expected)) problem(`sitemap.xml lists ${listed.join(', ') || 'nothing'}, expected ${expected.join(', ')}`);
  }
  const robotsFile = join(dir, 'robots.txt');
  if (!existsSync(robotsFile)) problem('robots.txt is missing');
  else if (!readFileSync(robotsFile, 'utf8').includes(`Sitemap: ${SITE_URL}/sitemap.xml`)) problem('robots.txt does not name the sitemap');
  if (!existsSync(join(dir, 'og.png'))) problem('og.png, the Open Graph image, is missing');

  const crests = listedCrests(data.entries);
  const { leaks, missing } = spoilers(data);
  for (const id of missing) problem(`the watch list holds match ${id}, which the matches data lacks: its result can't be checked`);
  for (const path of files(dir)) {
    const name = relative(dir, path);
    if (name.endsWith('.map')) problem(`${name}: a source map in the build`);
    if (!/\.(html|js|css|json|xml|txt)$/.test(name)) continue;
    const content = readFileSync(path, 'utf8');
    for (const pattern of BANNED) if (pattern.test(content)) problem(`${name}: matches ${pattern}, which the new site dropped`);
    if (name.endsWith('.html') && GOOGLE_TAG.test(content)) problem(`${name}: names Google's analytics tag, which only loads after "Accept"`);
    if (!/\.(html|js|json|css)$/.test(name)) continue;
    // A stylesheet the Watch page loads could show a crest before the click
    if (name.endsWith('.css')) for (const teams of crestsIn(content, crests)) problem(`${name}: shows ${teams.join(' / ')}'s crest, which only a revealed side may show`);
    const { data, code, values, text } = parts(name, content);
    const key = data.match(RESULT_KEY) ?? code.match(RESULT_KEY_IN_CODE);
    if (key) problem(`${name}: holds a match result field (${key[0].trim()}), a spoiler`);
    // Numbers only in data and value attributes: a bundle, and a page's text, hold years and sizes of their own.
    for (const leak of leaks) {
      if (leak.number?.test(data) || values.some((value) => leak.inAttribute?.test(value))) {
        problem(`${name}: holds a winner's team id or a map length of listed ${leak.match}, a spoiler`);
      }
      if (leak.score?.test(text) || leak.code?.test(code)) problem(`${name}: holds the score or map count of listed ${leak.match}, a spoiler`);
      if (leak.winner?.test(text)) problem(`${name}: holds the winner of listed ${leak.match}, a spoiler`);
    }
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('usage: node tools/check-build.mjs <dir>');
    process.exit(2);
  }
  const problems = checkBuild(dir);
  if (problems.length) {
    console.error(`Build check failed for ${dir}:\n${problems.map((p) => `- ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`Build check passed: ${dir}`);
}
