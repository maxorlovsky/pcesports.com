<script setup lang="ts">
const route = useRoute();

// `/` is the Watch page too, its Saved view sits under the Watch tab, and every guide under the Guides tab. Worked
// out in the build's HTML, so the tab shows without JavaScript. On a guide (or Saved), its tab is the current section,
// not the current page.
const tabs = computed((): { to: string; label: string; current?: 'page' | 'true' }[] => [
  {
    to: '/watch',
    label: 'Watch',
    current: route.path === '/' || route.path === '/watch' ? 'page' : route.path.startsWith('/watch/') ? 'true' : undefined,
  },
  { to: '/guides', label: 'Guides', current: route.path === '/guides' ? 'page' : route.path.startsWith('/guides/') ? 'true' : undefined },
]);
</script>

<template>
  <header class="site-header">
    <div class="container site-header-inner">
      <div class="brand-group">
        <NuxtLink to="/watch" class="brand">
          <span class="brand-pc">PC</span>esports
        </NuxtLink>
        <!-- The game as text: Valve's Counter-Strike 2 logo is not cleared for this site -->
        <span class="game" title="Counter-Strike 2">CS2</span>
      </div>
      <nav aria-label="Main">
        <ul class="tabs">
          <li v-for="tab in tabs" :key="tab.to">
            <NuxtLink :to="tab.to" class="tab" :class="{ current: tab.current }" :aria-current="tab.current">
              {{ tab.label }}
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 5;
  background: var(--color-header-bg);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--color-border-strong);
}

.site-header-inner {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 3.5rem;
}

.brand-group {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.brand {
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
  text-decoration: none;
  text-transform: uppercase;
}

.brand:hover {
  color: var(--color-text);
}

.brand-pc {
  color: var(--color-main);
}

.game {
  padding-left: var(--space-3);
  border-left: 1px solid var(--color-border-strong);
  color: var(--color-text-muted);
  font-family: var(--font-display);
  font-size: 1.125rem;
  font-style: italic;
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 1.4;
}

nav {
  display: flex;
}

.tabs {
  display: flex;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tabs li {
  display: flex;
}

.tab {
  display: flex;
  align-items: center;
  min-width: 3rem;
  padding: 0 clamp(var(--space-3), 2.5vw, var(--space-5));
  border-bottom: 3px solid transparent;
  color: var(--color-text-muted);
  font-family: var(--font-display);
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-decoration: none;
  touch-action: manipulation;
}

.tab:hover {
  color: var(--color-text);
}

.tab.current {
  border-bottom-color: var(--color-main);
  color: var(--color-main);
}

.tab:focus-visible {
  outline-offset: -3px;
}

@media (width <= 420px) {
  .brand {
    font-size: 1.3rem;
  }

  .game {
    font-size: 1rem;
  }
}
</style>
