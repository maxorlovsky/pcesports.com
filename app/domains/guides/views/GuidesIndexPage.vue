<script setup lang="ts">
import { usePageSeo } from '../../site/ui/index.ts';
import { CATEGORIES } from '../guides.ts';
import type { GuideSummary } from '../guides.ts';

usePageSeo({
  title: 'CS2 guides',
  description: 'Short CS2 guides for viewers who don\'t follow every match, each one read in a few minutes.',
  path: '/guides',
});

// Read at build time, on the server, as each guide's page is: the list's payload holds the summaries only.
const { data: guides } = await useAsyncData('guides', async (): Promise<GuideSummary[]> => {
  if (!import.meta.server) return [];
  const { guideSummaries } = await import('../load.ts');
  return guideSummaries();
}, { default: () => [] });

// One column per category, each in the guides' own order
const columns = computed(() => CATEGORIES
  .map((category, index) => ({ category, id: `category-${index}`, guides: (guides.value ?? []).filter((guide) => guide.category === category) }))
  .filter((column) => column.guides.length));
</script>

<template>
  <div class="container page">
    <header class="title">
      <svg class="title-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5Zm0 0v13" />
      </svg>
      <h1>CS2 guides</h1>
    </header>

    <div class="columns">
      <section v-for="column in columns" :key="column.category" class="column" :aria-labelledby="column.id">
        <h2 :id="column.id">{{ column.category }}</h2>
        <ul class="guides">
          <li v-for="guide in column.guides" :key="guide.slug">
            <NuxtLink :to="`/guides/${guide.slug}`" class="guide">
              <span>{{ guide.title }}</span>
              <span class="guide-meta">{{ guide.minutes }} min<span class="guide-arrow" aria-hidden="true">↗</span></span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.page {
  padding-top: var(--space-4);
}

.title {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-5) clamp(var(--space-4), 4vw, var(--space-6));
  border-left: 4px solid var(--color-main);
  background: var(--color-surface-raised);
}

.title h1 {
  margin: 0;
  font-size: clamp(2.25rem, 1.6rem + 2.4vw, 3rem);
  line-height: 1;
  text-transform: uppercase;
}

.title-icon {
  flex: none;
  fill: none;
  stroke: var(--color-main);
  stroke-width: 1.75;
  stroke-linejoin: round;
}

.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: var(--space-5) var(--space-4);
  margin-top: var(--space-5);
}

.column h2 {
  margin: 0;
  padding-bottom: var(--space-2);
  border-bottom: 2px solid var(--color-main);
  font-size: clamp(1.6rem, 1.3rem + 1vw, 1.9rem);
  text-transform: uppercase;
}

.guides {
  margin: 0;
  padding: 0;
  list-style: none;
}

.guide {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: 3rem;
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--color-border-strong);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  line-height: 1.45;
  text-decoration: none;
}

.guide:hover {
  color: var(--color-main);
}

.guide-meta {
  display: flex;
  flex: none;
  gap: var(--space-3);
  color: var(--color-text-faint);
  font-weight: var(--font-weight-regular);
  white-space: nowrap;
}

.guide-arrow {
  color: var(--color-main);
}
</style>
