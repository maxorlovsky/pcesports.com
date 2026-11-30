<script setup lang="ts">
import { usePageSeo } from '../../site/ui/index.ts';
import { crestOf, initialsOf } from '../../watch/index.ts';
import { availability, recapPath, REPOSITORY } from '../compare.ts';
const id = Number(useRoute().params.id);
const { data: recap } = await useAsyncData(`vrs-${id}`, async () => {
  if (!import.meta.server) return null;
  const { loadRecaps } = await import('../archive.ts');
  return loadRecaps().find((r) => r.event.id === id) ?? null;
});
if (!recap.value) throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true });
const date = (iso: string, year: boolean) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: year ? 'numeric' : undefined, timeZone: 'UTC' }).format(new Date(iso));
const earlier = date(recap.value.earlier, recap.value.earlier.slice(0, 4) !== recap.value.later.slice(0, 4));
const later = date(recap.value.later, true);
const rows = recap.value.rows.map((row) => ({ ...row, crest: crestOf(row.team) }));
const title = `${recap.value.event.name} VRS recap`;
const eventName = recap.value.event.name.match(/^IEM (.+ Major) \d{4}$/)?.[1] ?? recap.value.event.name;
const description = rows.length ? `Global VRS change of ${eventName} teams between Valve's ${earlier} and ${later} releases.` : availability[recap.value.unavailable ?? 'missing'];
usePageSeo({ title, description, path: recapPath(id) });
</script>

<template>
  <article v-if="recap" class="container recap">
    <NuxtLink to="/watch">Watch</NuxtLink>
    <h1>{{ title }}</h1>
    <p v-if="rows.length">{{ description }}</p>
    <details class="recap-disclosure" data-nosnippet>
      <summary v-if="rows.length">Show results of every event Valve counted up to {{ later }}, not only the {{ eventName }}</summary>
      <summary v-else>Recap availability</summary>
      <p v-if="rows.length">Valve adds an event once it has finished, so any change between the two comes from every event added in that time, not only the {{ eventName.endsWith(' Major') ? 'Major' : eventName }}, and from older results losing weight. <a :href="REPOSITORY">Figures on Valve's GitHub.</a></p>
      <ul v-if="rows.length">
        <li v-for="row in rows" :key="row.team">
          <strong class="team">
            <img v-if="row.crest" class="crest" :class="{ light: row.crest.light }" :src="row.crest.src" alt="" width="32" height="32" loading="lazy">
            <span v-else class="crest initials" aria-hidden="true">{{ initialsOf(row.team) }}</span>
            {{ row.team }}
          </strong>
          <div>{{ row.movement }}<small v-if="row.earlierUnconfirmed ?? !row.movement.includes(' -> ')">Earlier roster unconfirmed.</small></div>
          <small><a v-if="row.before" :href="row.before" :aria-label="`${row.team} standings on ${earlier}`">{{ earlier }}</a> <a v-if="row.after" :href="row.after" :aria-label="`${row.team} standings on ${later}`">{{ later }}</a></small>
        </li>
      </ul>
      <p v-else>{{ availability[recap.unavailable ?? 'missing'] }}</p>
      <p v-if="rows.length && recap.incompleteIdentities">Only confirmed rosters are shown. Some participants could not be matched.</p>
    </details>
    <p><a :href="REPOSITORY">Valve Regional Standings (event data: HLTV.org)</a></p>
  </article>
</template>

<style scoped>
.recap {
  max-width: 52rem;
  padding-block: var(--space-7);
}

h1,
p,
details {
  margin-block: var(--space-4);
}

details {
  border-block: 1px solid var(--color-border);
  padding-block: var(--space-4);
}

summary {
  cursor: pointer;
  font-weight: 700;
}

ul {
  padding: 0;
  list-style: none;
}

li {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: var(--space-2);
  border-top: 1px solid var(--color-border);
  padding-block: var(--space-3);
}

.team {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  overflow-wrap: anywhere;
}

.crest {
  flex: none;
  width: 2rem;
  height: 2rem;
  object-fit: contain;
}

.light,
.initials {
  background: #e9edf1;
  color: #0d131f;
}

.initials {
  display: grid;
  place-items: center;
}

li div small {
  display: block;
  white-space: normal;
}

li div {
  font-variant-ligatures: none;
  white-space: nowrap;
}

small a + a {
  margin-inline-start: var(--space-2);
}
</style>
