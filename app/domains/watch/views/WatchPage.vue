<script setup lang="ts">
import { DATA_CREDITS } from '../../site/index.ts';
import { usePageSeo } from '../../site/ui/index.ts';
import { bannerOf } from '../art.ts';
import type { ShownEntry } from '../list.ts';
import { LIST_DAYS } from '../page.ts';
import { savedOf } from '../saved.ts';
import { dayRange, eventSections } from '../sections.ts';
import EventBanner from '../ui/EventBanner.vue';
import MatchCard from '../ui/MatchCard.vue';
import SavedLink from '../ui/SavedLink.vue';
import { useRevealed } from '../ui/useRevealed.ts';
import { useSaved } from '../ui/useSaved.ts';
import { useWatched } from '../ui/useWatched.ts';
import { PROGRESS_STEPS, watchedCount } from '../watched.ts';

// `/watch` and `/` both show this page: one canonical address, `/watch`, which the sitemap lists.
usePageSeo({
  title: 'Which CS2 matches to watch, without spoilers',
  description: 'Which CS2 matches are worth your evening, with links to the official full-match VODs and no spoilers before you click.',
  path: '/watch',
});

// The list is read at build time, on the server: the page's HTML and payload get the entries it shows and nothing
// else, and the data file never reaches the browser.
const { data: entries } = await useAsyncData('watch-list', async (): Promise<ShownEntry[]> => {
  if (!import.meta.server) return [];
  const { shownEntries } = await import('../server/index.ts');
  return shownEntries(new Date());
}, { default: () => [] });

const sections = computed(() => eventSections(entries.value ?? []).map((section, index) => ({
  ...section,
  id: `event-${index}`,
  dates: dayRange(section.from, section.to),
  art: bannerOf(section.event),
})));
const topVideo = computed(() => entries.value?.[0]?.videoId);

// Watched replays: kept in the browser, so the controls show only once the page's script has read the storage, and
// not at all where storage is blocked. The progress counts the whole shortlist, whatever "Hide watched" shows.
const { available: canMark, watched, setWatched } = useWatched();
const hideWatched = ref(false);
const listed = computed(() => (entries.value ?? []).map((entry) => entry.matchId));
const watchedListed = computed(() => watchedCount(listed.value, watched.value));
const isShown = (entry: ShownEntry) => !(hideWatched.value && watched.value.has(entry.matchId));
const anyShown = computed(() => (entries.value ?? []).some(isShown));
const hideWatchedButton = ref<HTMLButtonElement[]>([]);

// Saved for later: kept in the browser too, and found again in the Saved view (/watch/saved) once the match has left
// the shortlist. Saving marks nothing watched and opens no team.
const { available: canSave, saved, list: savedList, setSaved } = useSaved();

// A card that "Hide watched" takes away takes the focus with it: it goes to the next card still shown, or the one
// before, or else the button that shows the watched ones again.
const onWatched = async (entry: ShownEntry, value: boolean, card: HTMLElement) => {
  setWatched(entry.matchId, value);
  if (!value || !hideWatched.value) return;
  await nextTick();
  const cards = [...(page.value?.querySelectorAll<HTMLElement>('.card') ?? [])];
  const at = cards.indexOf(card);
  const shown = (other: HTMLElement) => other.getClientRects().length > 0;
  const next = cards.slice(at + 1).find(shown) ?? cards.slice(0, Math.max(at, 0)).reverse().find(shown);
  (next?.querySelector<HTMLElement>('.mark') ?? hideWatchedButton.value[0])?.focus();
};

// "Hide teams" closes every revealed side at once. It needs the page's script, so it shows only once that runs; the
// toggle event doesn't bubble, so the page listens in the capture phase.
// Pressing it removes it, so focus moves to the shortlist's title rather than falling back to the page.
const page = ref<HTMLElement | null>(null);
const shortlistTitle = ref<HTMLElement[]>([]);
const { revealed, countRevealed, hideTeams: closeSides } = useRevealed(page);
const hideTeams = () => {
  closeSides();
  shortlistTitle.value[0]?.focus();
};
// Showing or hiding cards opens or closes no side, so it fires no toggle
watch([hideWatched, watched], () => nextTick(countRevealed));

// Somewhere to go when no match is listed: the guides a returning viewer starts with.
const starterGuides = [
  { to: '/guides/how-cs2-majors-work', title: 'How CS2 Majors work' },
  { to: '/guides/how-the-valve-regional-standings-work', title: 'How the Valve Regional Standings work' },
  { to: '/guides/cs2-season-in-5-minutes', title: 'The CS2 season in five minutes' },
];

const promises = [
  {
    title: 'Only the matches worth it',
    text: 'Each finished tier-1 CS2 match gets a label that weighs what was at stake with how close it got. Never the score.',
  },
  {
    title: 'No spoilers before you click',
    text: 'No scores, no winners, no map counts, no video lengths or thumbnails. Even each team waits for your tap, or for you to mark the match watched, because a final\'s line-up gives the semi-finals away.',
  },
  {
    title: 'The official full VOD',
    text: 'Every match links to the organiser\'s own full-match video, so you watch it the way it was broadcast. Where the site has also found the organiser\'s official highlights of the match, Watch VOD offers those too.',
  },
];
</script>

<template>
  <div ref="page" class="container watch" @toggle.capture="countRevealed">
    <h1 class="visually-hidden">What should I watch?</h1>

    <template v-if="sections.length">
      <section v-for="(section, index) in sections" :key="section.event" class="event" :aria-labelledby="section.id">
        <EventBanner :title="section.event" :title-id="section.id" :dates="section.dates" :art="section.art" :compact="index > 0" />

        <div v-if="index === 0" class="shortlist-head">
          <p ref="shortlistTitle" class="shortlist-title" tabindex="-1">Replay shortlist</p>
          <div class="shortlist-tools">
            <SavedLink :count="canSave ? savedList.length : null" />
            <!-- Its line is held, invisible, until the controls show: on a narrow screen the cards would jump -->
            <p class="progress" :class="{ pending: !canMark }" aria-live="polite">
              <span v-if="listed.length <= PROGRESS_STEPS" class="progress-bar" aria-hidden="true">
                <span v-for="(_, step) in listed" :key="step" class="progress-step" :class="{ done: step < watchedListed }" />
              </span>
              <span v-else class="progress-bar progress-track" aria-hidden="true">
                <span class="progress-fill" :style="{ width: `${(100 * watchedListed) / listed.length}%` }" />
              </span>
              {{ watchedListed }} of {{ listed.length }} watched
            </p>
            <button
              v-if="canMark && (watchedListed || hideWatched)"
              ref="hideWatchedButton"
              type="button"
              class="tool"
              :aria-pressed="hideWatched"
              @click="hideWatched = !hideWatched"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                <path d="m4 12.5 5 5L20 6.5" />
              </svg>
              Hide watched
            </button>
            <button v-if="revealed" type="button" class="tool" @click="hideTeams">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              Hide teams
            </button>
            <p v-else-if="anyShown" class="shortlist-hint">Tap a crest to reveal one team</p>
          </div>
        </div>

        <section
          v-for="(group, groupIndex) in section.groups"
          v-show="group.entries.some(isShown)"
          :key="group.label"
          class="group"
          :aria-labelledby="`${section.id}-${groupIndex}`"
        >
          <h3 :id="`${section.id}-${groupIndex}`" class="group-title">{{ group.label }} · official full-match replays</h3>
          <ol class="cards">
            <MatchCard
              v-for="entry in group.entries"
              v-show="isShown(entry)"
              :key="entry.videoId"
              :entry="entry"
              :top="entry.videoId === topVideo"
              :controls="canMark"
              :watched="canMark && watched.has(entry.matchId)"
              :saveable="canSave"
              :saved="canSave && saved.has(entry.matchId)"
              @watched="(value, card) => onWatched(entry, value, card)"
              @saved="(value) => setSaved(savedOf(entry), value)"
            />
          </ol>
        </section>
        <p v-if="hideWatched && !section.groups.some((group) => group.entries.some(isShown))" class="all-watched">
          Every replay of this event is marked watched.
        </p>
      </section>

      <ul class="credits">
        <li v-for="credit in DATA_CREDITS" :key="credit.url">
          <a :href="credit.url" rel="noopener" class="credit">{{ credit.label }}</a>
        </li>
      </ul>
    </template>

    <section v-else class="event" aria-labelledby="event-none">
      <EventBanner title="No replays this week" title-id="event-none" />
      <p class="empty-text">
        No finished tier-1 CS2 match with an official VOD in the last {{ LIST_DAYS }} days. The list fills up again with
        the next event. Meanwhile, catch up on how the season works:
      </p>
      <ul class="starter-guides">
        <li v-for="guide in starterGuides" :key="guide.to">
          <NuxtLink :to="guide.to" class="starter-guide">{{ guide.title }}</NuxtLink>
        </li>
      </ul>
      <p class="empty-saved">
        Replays you saved for later stay in <SavedLink :count="canSave ? savedList.length : null" />
      </p>
    </section>

    <section class="how" aria-labelledby="how-title">
      <h2 id="how-title" class="how-title">How it works</h2>
      <ol class="promises">
        <li v-for="(promise, index) in promises" :key="promise.title" class="promise">
          <span class="promise-number" aria-hidden="true">{{ index + 1 }}</span>
          <h3>{{ promise.title }}</h3>
          <p>{{ promise.text }}</p>
        </li>
      </ol>
      <p class="how-more">
        How the labels are worked out, and more short reads for busy viewers:
        <NuxtLink to="/guides">read the guides</NuxtLink>.
      </p>
    </section>
  </div>
</template>

<style scoped>
.watch {
  padding-top: var(--space-4);
}

.event + .event {
  margin-top: var(--space-7);
}

.shortlist-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
  min-height: 2.75rem;
  margin-top: var(--space-4);
}

.shortlist-head p {
  margin: 0;
}

.shortlist-title {
  font-family: var(--font-display);
  font-size: clamp(1.6rem, 1.3rem + 1vw, 2rem);
  font-weight: 700;
  line-height: 1.1;
  text-transform: uppercase;
}

.shortlist-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
}

.progress {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--color-text-muted);
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
}

.progress.pending {
  visibility: hidden;
}

.progress-bar {
  display: flex;
  gap: 2px;
  width: 4rem;
}

.progress-track {
  height: 4px;
  background: var(--color-border-strong);
}

.progress-fill {
  background: var(--color-main);
}

.progress-step {
  flex: 1;
  height: 4px;
  background: var(--color-border-strong);
}

.progress-step.done {
  background: var(--color-main);
}

.all-watched {
  margin: var(--space-4) 0 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.shortlist-hint {
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.tool {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 2.75rem;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface-raised);
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-size-sm);
  cursor: pointer;
  touch-action: manipulation;
}

.tool:hover {
  border-color: var(--color-main);
}

.tool svg {
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
}

.tool[aria-pressed='true'] {
  border-color: var(--color-main);
  background: var(--color-main-soft);
  color: var(--color-main);
}

.group {
  margin-top: var(--space-4);
}

.group-title {
  margin: 0 0 var(--space-2);
  color: var(--color-text-muted);
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.credits {
  margin: var(--space-4) 0 0;
  padding: 0;
  list-style: none;
  font-size: var(--font-size-sm);
}

.credit {
  color: var(--color-text-muted);
  text-decoration: none;
}

.credit:hover {
  color: var(--color-text);
  text-decoration: underline;
}

.empty-text {
  max-width: var(--width-text);
  margin: var(--space-5) 0 var(--space-3);
  color: var(--color-text-muted);
}

.starter-guides {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.starter-guide {
  display: flex;
  align-items: center;
  min-height: 3rem;
  padding: var(--space-2) var(--space-4);
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text);
  font-weight: var(--font-weight-bold);
  text-decoration: none;
}

.empty-saved {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  margin: var(--space-4) 0 0;
  color: var(--color-text-muted);
}

.starter-guide:hover {
  border-color: var(--color-main);
  color: var(--color-main);
}

.how {
  margin-top: var(--space-8);
}

.how-title {
  text-transform: uppercase;
}

.promises {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: var(--space-3);
  margin: var(--space-4) 0 0;
  padding: 0;
  list-style: none;
}

.promise {
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  background: var(--color-surface);
}

.promise-number {
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  margin-bottom: var(--space-3);
  background: var(--color-main-soft);
  color: var(--color-main);
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 700;
}

.promise h3 {
  margin-bottom: var(--space-2);
}

.promise p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.how-more {
  max-width: var(--width-text);
  margin: var(--space-5) 0 0;
  color: var(--color-text-muted);
}
</style>
