<script setup lang="ts">
import { crestOf, initialsOf } from '../art.ts';

const props = defineProps<{
  team: string;
  /** 0 for the first team, 1 for the second. */
  side: 0 | 1;
}>();

const which = computed(() => (props.side ? 'second' : 'first'));
const crest = computed(() => crestOf(props.team));
const initials = computed(() => initialsOf(props.team));
</script>

<template>
  <!--
    One team, behind its own tap: a native disclosure, so it works without JavaScript and tells a screen reader whether
    it is open. Closed, the side shows and names nothing of the team; the name and crest sit in the hidden part.
  -->
  <details class="side" :class="`side-${side}`">
    <summary class="side-toggle">
      <span class="side-face side-closed">
        <span class="crest crest-hidden" aria-hidden="true">?</span>
        <span class="side-name">Team hidden<span class="visually-hidden"> (reveal the {{ which }} team)</span></span>
      </span>
      <span class="side-hide visually-hidden">Hide the {{ which }} team</span>
    </summary>
    <div class="side-face side-revealed">
      <img v-if="crest" :src="crest.src" alt="" class="crest crest-art" :class="{ 'crest-light': crest.light }" width="64" height="64" loading="lazy">
      <span v-else class="crest crest-initials" aria-hidden="true">{{ initials }}</span>
      <span class="side-name">{{ team }}</span>
    </div>
  </details>
</template>

<style scoped>
.side {
  position: relative;
  min-width: 0;
}

.side-toggle {
  display: block;
  border-radius: var(--radius-sm);
  cursor: pointer;
  list-style: none;
  touch-action: manipulation;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.side-toggle::-webkit-details-marker {
  display: none;
}

/* Open, the toggle lies over the revealed team: tapping the crest again hides it */
.side[open] > .side-toggle {
  position: absolute;
  inset: 0;
  z-index: 1;
}

.side[open] .side-closed,
.side:not([open]) .side-hide {
  display: none;
}

.side-face {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-1);
  text-align: center;
}

.crest {
  display: grid;
  place-items: center;
  width: 4rem;
  height: 4rem;
  clip-path: polygon(14% 0, 100% 0, 100% 86%, 86% 100%, 0 100%, 0 14%);
  font-family: var(--font-display);
  font-weight: 700;
  line-height: 1;
}

.crest-hidden {
  background: #0d131f;
  color: var(--color-text-muted);
  font-size: 2.25rem;
  transition: color 0.15s;
}

.side-toggle:hover .crest-hidden {
  color: var(--color-main);
}

.crest-initials {
  background: #e9edf1;
  color: #0d131f;
  font-size: 1.75rem;
  letter-spacing: 0.02em;
}

.crest-art {
  padding: 0.375rem;
  object-fit: contain;
  background: #0d131f;
}

.crest-art.crest-light {
  background: #e9edf1;
}

.side-name {
  max-width: 100%;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.side-closed .side-name {
  color: var(--color-text-muted);
}
</style>
