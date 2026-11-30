<script setup lang="ts">
defineProps<{
  /** How many replays are saved, once the page has read the storage; null before, or where storage is blocked. */
  count: number | null;
}>();
</script>

<template>
  <!-- In the build's HTML, so it holds its place before the count is known and works with JavaScript off -->
  <NuxtLink to="/watch/saved" class="saved-link">
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path d="M6 3.5h12v17l-6-4.5-6 4.5Z" />
    </svg>
    Saved<span class="visually-hidden"> replays</span><template v-if="count">
      <span class="saved-count">{{ count }}</span>
    </template>
  </NuxtLink>
</template>

<style scoped>
.saved-link {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 2.75rem;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface-raised);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  text-decoration: none;
  touch-action: manipulation;
}

.saved-link:hover {
  border-color: var(--color-main);
  color: var(--color-text);
}

.saved-link svg {
  fill: none;
  stroke: currentcolor;
  stroke-linejoin: round;
  stroke-width: 2;
}

.saved-count {
  min-width: 1.25rem;
  padding: 0 var(--space-1);
  background: var(--color-main-soft);
  color: var(--color-main);
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  text-align: center;
}
</style>
