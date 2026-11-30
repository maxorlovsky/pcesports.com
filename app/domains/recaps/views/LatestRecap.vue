<script setup lang="ts">
import { availability, recapPath } from '../compare.ts';
if (import.meta.prerender) {
  const { loadRecaps } = await import('../archive.ts');
  prerenderRoutes(loadRecaps().map((r) => recapPath(r.event.id)));
}
const { data: archive } = await useAsyncData('latest-recap', async () => {
  if (import.meta.server) {
    const { loadArchive } = await import('../archive.ts');
    const { recaps, notices = [] } = loadArchive();
    const latest = recaps.find((r) => r.rows.length);
    return { latest: latest && { path: recapPath(latest.event.id), name: latest.event.name }, notices };
  }
  return null;
});
</script>

<template>
  <aside v-if="archive && (archive.latest || archive.notices.length)" class="container latest">
    <NuxtLink v-if="archive.latest" :to="archive.latest.path">{{ archive.latest.name }} VRS recap</NuxtLink>
    <details v-if="archive.notices.length" data-nosnippet>
      <summary>Event recap availability</summary>
      <ul>
        <li v-for="notice in archive.notices" :key="notice.id">
          <strong>{{ notice.name }}</strong> · {{ availability[notice.reason] }}
        </li>
      </ul>
    </details>
  </aside>
</template>

<style scoped>
.latest {
  padding-block: var(--space-4);
}
</style>
