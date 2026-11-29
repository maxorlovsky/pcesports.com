<script setup lang="ts">
import type { CardEntry } from '../list.ts';
import TeamSide from './TeamSide.vue';

const props = defineProps<{
  entry: CardEntry;
  /** The list's first match: the page's first action. */
  top?: boolean;
  /** Show "Mark watched": the page's script runs and the browser can keep the mark. */
  controls?: boolean;
  watched?: boolean;
  /** Show the Save toggle: the page's script runs and the browser can keep the saved list. */
  saveable?: boolean;
  saved?: boolean;
  /** Name the event above the stage: a card outside its event's section (the Saved view). */
  showEvent?: boolean;
}>();

const emit = defineEmits<{
  /** The visitor marked the match watched, or undid it. */
  watched: [watched: boolean, card: HTMLElement];
  /** The visitor saved the match for later, or removed it. Saving marks nothing watched and opens no team. */
  saved: [saved: boolean, card: HTMLElement];
}>();

const dateFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const day = computed(() => dateFormat.format(new Date(`${props.entry.date}T00:00:00Z`)));
const youtube = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
// Only the videos the build has now: a card with neither says its replay is unavailable
const vodUrl = computed(() => (props.entry.videoId ? youtube(props.entry.videoId) : null));
const highlightsUrl = computed(() => (props.entry.highlightId ? youtube(props.entry.highlightId) : null));
const match = computed(() => `${props.entry.event}, ${props.entry.stage}, ${day.value}`);

// With both cuts, "Watch VOD" opens a menu of the two links: a <details>, so it opens without the page's script too.
// The script adds what a menu is expected to do: Escape closes it and gives the focus back, the arrow keys move between
// its links, and a press or a focus outside it closes it. Picking a link closes it too, and gives the focus back to
// "Watch VOD" rather than leaving it on a link that is no longer shown.
const menu = ref<HTMLDetailsElement | null>(null);
const menuLinks = () => [...(menu.value?.querySelectorAll<HTMLAnchorElement>('.vod-option') ?? [])];
const closeMenu = (focusSummary = false) => {
  if (!menu.value?.open) return;
  menu.value.open = false;
  if (focusSummary) menu.value.querySelector<HTMLElement>('summary')?.focus();
};
const onPointerOutside = (event: PointerEvent) => {
  if (!menu.value?.contains(event.target as Node)) closeMenu();
};
// Escape counts wherever the focus is: a browser that doesn't focus a clicked summary (Safari) leaves it outside.
const onEscape = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !menu.value?.open) return;
  event.preventDefault();
  closeMenu(true);
};
const listen = (on: boolean) => {
  if (on) {
    document.addEventListener('pointerdown', onPointerOutside);
    document.addEventListener('keydown', onEscape);
  } else {
    document.removeEventListener('pointerdown', onPointerOutside);
    document.removeEventListener('keydown', onEscape);
  }
};
const onMenuToggle = () => listen(Boolean(menu.value?.open));
onBeforeUnmount(() => listen(false));
const onMenuKey = (event: KeyboardEvent) => {
  if (!menu.value) return;
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  menu.value.open = true;
  const links = menuLinks();
  const at = links.indexOf(document.activeElement as HTMLAnchorElement);
  const step = event.key === 'ArrowDown' ? 1 : -1;
  const next = at === -1 ? (step === 1 ? 0 : links.length - 1) : (at + step + links.length) % links.length;
  links[next]?.focus();
};
const onMenuFocusOut = (event: FocusEvent) => {
  const to = event.relatedTarget as Node | null;
  if (to && !menu.value?.contains(to)) closeMenu();
};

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

// A watched match shows both its teams: the visitor saw it. That holds for a mark read from storage after mount too,
// and for a card created already watched (the Saved view renders its cards once it has read the storage).
const openBoth = () => sides().forEach((side) => {
  side.open = true;
});
watch(() => props.watched, (watched) => {
  if (watched) openBoth();
}, { flush: 'post' });
onMounted(() => {
  if (props.watched) openBoth();
});

const toggleSaved = () => {
  if (card.value) emit('saved', !props.saved, card.value);
};
</script>

<template>
  <li ref="card" class="card" :class="{ top, watched }">
    <p v-if="showEvent" class="card-event">{{ entry.event }}</p>
    <p class="card-head">
      <span class="card-stage">{{ entry.stage }}</span>
      <time :datetime="entry.date">{{ day }}</time>
      <!--
        A toggle: its name stays "Save for later", and its pressed state says whether the match is saved. Its place is
        held until the script has read the storage, so the head doesn't change when it shows.
      -->
      <button
        v-if="saveable"
        type="button"
        class="save"
        :aria-pressed="saved"
        :title="saved ? 'Saved: press to remove' : 'Save for later'"
        @click="toggleSaved"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
          <path d="M6 3.5h12v17l-6-4.5-6 4.5Z" />
        </svg>
        <span class="visually-hidden">Save for later: {{ match }}</span>
      </button>
      <span v-else class="save save-pending" aria-hidden="true" />
    </p>
    <div class="card-teams">
      <TeamSide :team="entry.teams[0]" :side="0" />
      <span class="versus" aria-hidden="true">vs</span>
      <TeamSide :team="entry.teams[1]" :side="1" />
    </div>
    <div class="card-actions">
      <details
        v-if="vodUrl && highlightsUrl"
        ref="menu"
        class="vod-menu"
        @toggle="onMenuToggle"
        @keydown="onMenuKey"
        @focusout="onMenuFocusOut"
      >
        <summary class="vod" :aria-label="`Watch VOD: ${match}, official highlights or full match`">
          Watch VOD <span class="vod-chevron" aria-hidden="true" />
        </summary>
        <div class="vod-options">
          <a
            class="vod-option"
            :href="highlightsUrl"
            target="_blank"
            rel="noopener"
            :aria-label="`Official highlights: ${match}, on YouTube`"
            @click="closeMenu(true)"
          >Official highlights <span aria-hidden="true">↗</span></a>
          <a
            class="vod-option"
            :href="vodUrl"
            target="_blank"
            rel="noopener"
            :aria-label="`Full match: ${match}, on YouTube`"
            @click="closeMenu(true)"
          >Full match <span aria-hidden="true">↗</span></a>
        </div>
      </details>
      <a
        v-else-if="vodUrl"
        class="vod"
        :href="vodUrl"
        target="_blank"
        rel="noopener"
        :aria-label="`Watch VOD: ${match}, on YouTube`"
      >Watch VOD <span class="vod-out" aria-hidden="true">↗</span></a>
      <a
        v-else-if="highlightsUrl"
        class="vod"
        :href="highlightsUrl"
        target="_blank"
        rel="noopener"
        :aria-label="`Official highlights: ${match}, on YouTube`"
      >Official highlights <span class="vod-out" aria-hidden="true">↗</span></a>
      <p v-else class="unavailable">
        Replay unavailable<span class="visually-hidden">: {{ match }}</span>
      </p>
      <!-- Its name says what a press does and which match it is for; the visible words start it -->
      <button v-if="controls" type="button" class="mark" @click="toggleWatched">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
          <path d="m4 12.5 5 5L20 6.5" />
        </svg>
        <template v-if="watched">
          Watched<span class="visually-hidden">: {{ match }}.{{ ' ' }}</span>
          <span class="mark-undo">Undo</span>
        </template>
        <template v-else>
          Mark watched<span class="visually-hidden">: {{ match }}</span>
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
  margin-left: auto;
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

.card-event {
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--color-border);
  overflow: hidden;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Watch VOD and Mark watched share the row; Save keeps a square of its own */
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

/* Both cuts: the menu's summary is the card's "Watch VOD", its links drop below it, over what follows */
.vod-menu {
  position: relative;
  display: grid;
}

summary.vod {
  list-style: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

summary.vod::-webkit-details-marker {
  display: none;
}

.vod-chevron {
  width: 0.45rem;
  height: 0.45rem;
  margin: -0.2rem 0 0 var(--space-1);
  border-right: 2px solid currentcolor;
  border-bottom: 2px solid currentcolor;
  transform: rotate(45deg);
}

.vod-menu[open] .vod-chevron {
  margin-top: 0.25rem;
  transform: rotate(225deg);
}

.vod-menu[open] summary.vod {
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.vod-options {
  position: absolute;
  z-index: 2;
  top: 100%;
  left: -1px;
  display: flex;
  flex-direction: column;
  min-width: calc(100% + 2px);
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface-raised);
  box-shadow: 0 0.5rem 1.5rem rgba(0, 0, 0, 0.45);
}

.vod-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 2.75rem;
  padding: var(--space-2) var(--space-3);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  text-decoration: none;
  white-space: nowrap;
  touch-action: manipulation;
}

.vod-option + .vod-option {
  border-top: 1px solid var(--color-border-strong);
}

.vod-option:hover {
  background: var(--color-main-soft);
  color: var(--color-main-strong);
}

.vod-option:focus-visible {
  outline-offset: -3px;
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

.unavailable {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 3rem;
  margin: 0;
  padding: var(--space-2) var(--space-3);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  text-align: center;
}

/* The head's last cell, edge to edge: its height is the head's, so showing it moves nothing */
.save {
  display: flex;
  flex: none;
  align-self: stretch;
  align-items: center;
  justify-content: center;
  width: 2.75rem;
  margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-3)) calc(-1 * var(--space-2)) 0;
  padding: 0;
  border: 0;
  border-left: 1px solid var(--color-border-strong);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  touch-action: manipulation;
}

.save svg {
  fill: none;
  stroke: currentcolor;
  stroke-linejoin: round;
  stroke-width: 2;
}

.save:hover {
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.save-pending {
  visibility: hidden;
}

.save:focus-visible {
  outline-offset: -3px;
}

.save[aria-pressed='true'] {
  color: var(--color-main);
}

.save[aria-pressed='true'] svg {
  fill: currentcolor;
}

.mark-undo {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  text-decoration: underline;
}
</style>
