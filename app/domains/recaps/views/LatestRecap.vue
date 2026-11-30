<script setup lang="ts">
import { recapPath } from '../compare.ts';
const { data: latest } = await useAsyncData('latest-recap', async () => {
  if (import.meta.server) {
    const { loadRecaps } = await import('../archive.ts');
    const archive = loadRecaps();
    prerenderRoutes(archive.map((r) => recapPath(r.event.id)));
    const recap = archive[0];
    if (recap) return { path: recapPath(recap.event.id), name: recap.event.name };
  }
  return null;
});
</script>

<template>
  <aside v-if="latest" class="container latest">
    <NuxtLink :to="latest.path">{{ latest.name }} VRS recap</NuxtLink>
  </aside>
</template>

<style scoped>
.latest {
  padding-block: var(--space-4);
}
</style>
