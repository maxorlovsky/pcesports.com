<script setup lang="ts">
import type { ShownEntry } from '../list.ts';
import TeamSide from './TeamSide.vue';

const props = defineProps<{
  entry: ShownEntry;
  /** The list's first match: the page's first action. */
  top?: boolean;
  /** Show "Mark watched": the page's script runs and the browser can keep the mark. */
  controls?: boolean;
  watched?: boolean;
}>();

const emit = defineEmits<{
  /** The visitor marked the match watched, or undid it. */
  watched: [watched: boolean, card: HTMLElement];
}>();

const dateFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const day = computed(() => dateFormat.format(new Date(`${props.entry.date}T00:00:00Z`)));
const vodUrl = computed(() => `https://www.youtube.com/watch?v=${encodeURIComponent(props.entry.videoId)}`);

const card = ref<HTMLElement | null>(null);
const sides = () => [...(card.value?.querySelectorAll<HTMLDetailsElement>('details.side') ?? [])];

// The sides as they were when the visitor marked the match watched on this visit: Undo puts them back. A match marked
// on an earlier visit has none, and Undo hides both teams.
let before: boolean[] | null = null;

const toggleWatched = () => {
  if (!card.value) return;
  if (!props.watched) {
    before = sides().map((side) => side.open);
    emit('watched', true, card.value);
    return;
  }
  sides().forEach((side, index) => {
    side.open = before?.[index] ?? false;
  });
  before = null;
  emit('watched', false, card.value);
};

// A watched match shows both its teams: the visitor saw it. That holds for a mark read from storage after mount too.
watch(() => props.watched, (watched) => {
  if (watched) {
    sides().forEach((side) => {
      side.open = true;
    });
  }
}, { flush: 'post' });
</script>

<template>
  <li ref="card" class="card" :class="{ top, watched }">
    <p class="card-head">
      <span class="card-stage">{{ entry.stage }}</span>
      <time :datetime="entry.date">{{ day }}</time>
    </p>
    <div class="card-teams">
      <TeamSide :team="entry.teams[0]" :side="0" />
      <span class="versus" aria-hidden="true">vs</span>
      <TeamSide :team="entry.teams[1]" :side="1" />
    </div>
    <div class="card-actions">
      <a
        class="vod"
        :href="vodUrl"
        target="_blank"
        rel="noopener"
        :aria-label="`Watch VOD: ${entry.event}, ${entry.stage}, ${day}, on YouTube`"
      >Watch VOD <span class="vod-out" aria-hidden="true">↗</span></a>
      <!-- Its name says what a press does and which match it is for; the visible words start it -->
      <button v-if="controls" type="button" class="mark" @click="toggleWatched">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
          <path d="m4 12.5 5 5L20 6.5" />
        </svg>
        <template v-if="watched">
          Watched<span class="visually-hidden">: {{ entry.event }}, {{ entry.stage }}, {{ day }}.{{ ' ' }}</span>
          <span class="mark-undo">Undo</span>
        </template>
        <template v-else>
          Mark watched<span class="visually-hidden">: {{ entry.event }}, {{ entry.stage }}, {{ day }}</span>
        </template>
      </button>
    </div>
  </li>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
}

.card.top {
  border-top: 3px solid var(--color-main);
}

.card-head {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
  margin: 0;
  padding: var(--space-2) var(--space-3);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  line-height: 1.4;
}

.card-stage {
  min-width: 0;
  text-wrap: balance;
  color: var(--color-text);
  font-weight: var(--font-weight-bold);
}

.card-head time {
  flex: none;
  color: var(--color-text-muted);
}

.card-teams {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-3) var(--space-2);
  background: linear-gradient(110deg, var(--color-surface-high) 0 44%, #141d2b 44% 56%, #29232a 56%);
}

.versus {
  color: var(--color-text-muted);
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-style: italic;
  font-weight: 700;
  text-transform: uppercase;
}

.card-actions {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  border-top: 1px solid var(--color-border-strong);
}

.vod,
.mark {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 3rem;
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface);
  font-size: var(--font-size-sm);
  touch-action: manipulation;
}

.vod {
  color: var(--color-main);
  font-weight: var(--font-weight-bold);
  text-decoration: none;
}

.mark {
  flex-wrap: wrap;
  gap: 0 var(--space-2);
  border: 0;
  border-left: 1px solid var(--color-border-strong);
  color: var(--color-text-muted);
  font-family: inherit;
  line-height: 1.3;
  cursor: pointer;
}

.vod::before {
  content: '';
  border-top: 0.4rem solid transparent;
  border-bottom: 0.4rem solid transparent;
  border-left: 0.65rem solid currentcolor;
}

.vod:focus-visible,
.mark:focus-visible {
  outline-offset: -3px;
}

.vod:hover {
  background: var(--color-main-soft);
  color: var(--color-main-strong);
}

.top .card-actions {
  border-top-color: var(--color-main);
}

.top .vod {
  background: var(--color-main);
  color: var(--color-on-main);
}

.top .vod:hover {
  background: var(--color-main-strong);
  color: var(--color-on-main);
}

/* The site's orange focus ring would vanish on the orange button */
.top .vod:focus-visible {
  outline-color: var(--color-text);
}

.mark svg {
  flex: none;
  fill: none;
  stroke: currentcolor;
  stroke-width: 2.5;
}

.mark:hover {
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.watched .mark {
  color: var(--color-main);
}

.mark-undo {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  text-decoration: underline;
}
</style>
