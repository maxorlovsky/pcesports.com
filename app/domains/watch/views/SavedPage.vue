<script setup lang="ts">
import { KEEP_DAYS } from '../../matches/index.ts';
import { DATA_CREDITS } from '../../site/index.ts';
import { usePageSeo } from '../../site/ui/index.ts';
import type { CardEntry } from '../list.ts';
import { LIST_DAYS } from '../page.ts';
import { savedCards, savedOf } from '../saved.ts';
import type { ReplayLinks } from '../saved.ts';
import MatchCard from '../ui/MatchCard.vue';
import { useRevealed } from '../ui/useRevealed.ts';
import { useSaved } from '../ui/useSaved.ts';
import { useWatched } from '../ui/useWatched.ts';

// Each visitor's own list, kept in their browser: nothing here for a search engine to show.
usePageSeo({
  title: 'Saved replays',
  description: 'The CS2 replays you saved for later, kept in your browser, with no spoilers before you click.',
  path: '/watch/saved',
  noindex: true,
});

// The videos the build has now, read at build time on the server: the saved list itself is in the browser only, so
// the page carries the current links of every match the data keeps, and the browser picks the saved ones.
const { data: links } = await useAsyncData('saved-links', async (): Promise<ReplayLinks[]> => {
  if (!import.meta.server) return [];
  const { replayLinks } = await import('../data.ts');
  return replayLinks(new Date());
}, { default: () => [] });

const { available: canSave, ready, list, setSaved } = useSaved();
const { available: canMark, watched, setWatched } = useWatched();
const cards = computed(() => savedCards(list.value, links.value ?? []));

const page = ref<HTMLElement | null>(null);
const title = ref<HTMLElement | null>(null);
const { revealed, countRevealed, hideTeams: closeSides } = useRevealed(page);
const hideTeams = () => {
  closeSides();
  title.value?.focus();
};
watch(cards, () => nextTick(countRevealed));

// Removing a replay takes its card away, and the focus goes to the next card's Save toggle, or the one before, or else
// the page's title.
const onSaved = async (entry: CardEntry, value: boolean, card: HTMLElement) => {
  const before = [...(page.value?.querySelectorAll<HTMLElement>('.card') ?? [])];
  const at = before.indexOf(card);
  setSaved(savedOf(entry), value);
  if (value) return;
  await nextTick();
  const after = [...(page.value?.querySelectorAll<HTMLElement>('.card') ?? [])];
  const next = after[at] ?? after[at - 1];
  (next?.querySelector<HTMLElement>('.save') ?? title.value)?.focus();
};
</script>

<template>
  <div ref="page" class="container saved" @toggle.capture="countRevealed">
    <NuxtLink to="/watch" class="back"><span aria-hidden="true">←</span> Replay shortlist</NuxtLink>
    <h1 ref="title" class="saved-title" tabindex="-1">Saved replays</h1>
    <p class="saved-intro">
      Replays you save on the shortlist stay here, in this browser, after they leave its {{ LIST_DAYS }} days. Each
      plays the organiser's official video for as long as the site keeps its link: up to {{ KEEP_DAYS }} days after the
      match, while the video is up and its channel verified. After that it shows as unavailable until you remove it.
    </p>

    <noscript>
      <p class="saved-note">Saved replays are kept in your browser, so this page needs JavaScript.</p>
    </noscript>
    <template v-if="ready">
      <p v-if="!canSave" class="saved-note">
        This browser doesn't let the site keep anything, so nothing can be saved here. The shortlist works as usual.
      </p>
      <p v-else-if="!cards.length" class="saved-note">
        Nothing saved yet. Press the bookmark on a shortlist card to keep its replay here.
      </p>
      <template v-else>
        <div class="saved-tools">
          <button v-if="revealed" type="button" class="tool" @click="hideTeams">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            Hide teams
          </button>
          <p v-else class="saved-hint">Tap a crest to reveal one team</p>
        </div>
        <ol class="cards">
          <MatchCard
            v-for="entry in cards"
            :key="entry.matchId"
            :entry="entry"
            show-event
            :controls="canMark"
            :watched="canMark && watched.has(entry.matchId)"
            saveable
            saved
            @watched="(value) => setWatched(entry.matchId, value)"
            @saved="(value, card) => onSaved(entry, value, card)"
          />
        </ol>
        <ul class="credits">
          <li v-for="credit in DATA_CREDITS" :key="credit.url">
            <a :href="credit.url" rel="noopener" class="credit">{{ credit.label }}</a>
          </li>
        </ul>
      </template>
    </template>
  </div>
</template>

<style scoped>
.saved {
  padding-top: var(--space-4);
}

.back {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 2.75rem;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  text-decoration: none;
}

.back:hover {
  color: var(--color-text);
}

.saved-title {
  margin: var(--space-2) 0 0;
  font-size: clamp(1.6rem, 1.3rem + 1vw, 2rem);
  text-transform: uppercase;
}

.saved-intro,
.saved-note {
  max-width: var(--width-text);
  margin: var(--space-3) 0 0;
  color: var(--color-text-muted);
}

.saved-note {
  color: var(--color-text);
}

.saved-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  min-height: 2.75rem;
  margin-top: var(--space-4);
}

.saved-hint {
  margin: 0;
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

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
  gap: var(--space-3);
  margin: var(--space-3) 0 0;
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
</style>
