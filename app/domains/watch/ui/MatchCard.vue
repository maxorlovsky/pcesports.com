<script setup lang="ts">
import type { ShownEntry } from '../list.ts';
import TeamSide from './TeamSide.vue';

const props = defineProps<{
  entry: ShownEntry;
  /** The list's first match: the page's first action. */
  top?: boolean;
}>();

const dateFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const day = computed(() => dateFormat.format(new Date(`${props.entry.date}T00:00:00Z`)));
const vodUrl = computed(() => `https://www.youtube.com/watch?v=${encodeURIComponent(props.entry.videoId)}`);
</script>

<template>
  <li class="card" :class="{ top }">
    <p class="card-head">
      <span class="card-stage">{{ entry.stage }}</span>
      <time :datetime="entry.date">{{ day }}</time>
    </p>
    <div class="card-teams">
      <TeamSide :team="entry.teams[0]" :side="0" />
      <span class="versus" aria-hidden="true">vs</span>
      <TeamSide :team="entry.teams[1]" :side="1" />
    </div>
    <a
      class="vod"
      :href="vodUrl"
      target="_blank"
      rel="noopener"
      :aria-label="`Watch VOD: ${entry.event}, ${entry.stage}, on YouTube`"
    >Watch VOD <span class="vod-out" aria-hidden="true">↗</span></a>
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

.vod {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 3rem;
  padding: var(--space-2) var(--space-4);
  border-top: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-main);
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-sm);
  text-decoration: none;
  touch-action: manipulation;
}

.vod::before {
  content: '';
  border-top: 0.4rem solid transparent;
  border-bottom: 0.4rem solid transparent;
  border-left: 0.65rem solid currentcolor;
}

.vod:focus-visible {
  outline-offset: -3px;
}

.vod:hover {
  background: var(--color-main-soft);
  color: var(--color-main-strong);
}

.top .vod {
  border-top-color: var(--color-main);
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
</style>
