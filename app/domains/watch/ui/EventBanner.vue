<script setup lang="ts">
defineProps<{
  /** The banner's heading: the event's name. */
  title: string;
  /** Its id, for the section the banner heads. */
  titleId: string;
  /** The listed matches' days, already written out ("2 Nov–8 Nov 2026"). */
  dates?: string;
  /** The event's cleared banner art (`bannerOf`), or null for the page's own. */
  art?: string | null;
  /** A smaller banner, for every event after the first. */
  compact?: boolean;
}>();
</script>

<template>
  <header class="banner" :class="{ compact }">
    <div class="banner-text">
      <p class="banner-eyebrow">Counter-Strike 2 · official replays</p>
      <h2 :id="titleId" class="banner-title">{{ title }}</h2>
      <p v-if="dates" class="banner-dates">{{ dates }}</p>
    </div>
    <img v-if="art" :src="art" alt="" class="banner-art">
    <!-- The site's own art: no event's artwork is cleared for it (the watch domain's README, "Artwork") -->
    <svg v-else class="banner-art banner-emblem" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <path d="M60 6 104 20v38c0 28-20 46-44 56-24-10-44-28-44-56V20Z" />
      <circle cx="60" cy="58" r="22" />
      <path d="M60 24v18M60 74v18M26 58h18M76 58h18" />
      <circle cx="60" cy="58" r="3.5" class="banner-emblem-dot" />
    </svg>
  </header>
</template>

<style scoped>
.banner {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 11rem;
  overflow: hidden;
  padding: var(--space-5) clamp(var(--space-5), 5vw, var(--space-7));
  border-left: 4px solid var(--color-main);
  background:
    repeating-linear-gradient(115deg, rgba(255, 255, 255, 0.035) 0 1px, transparent 1px 16px),
    linear-gradient(90deg, #1d1616 0%, #3a2315 38%, #7a4318 64%, #3b2417 84%, #2b1b18 100%);
}

.banner.compact {
  min-height: 0;
  padding-block: var(--space-4);
}

.banner-text {
  position: relative;
  z-index: 1;
  min-width: 0;
}

.banner p {
  margin: 0;
}

.banner-eyebrow,
.banner-dates {
  color: var(--color-secondary);
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.banner-title {
  margin: var(--space-2) 0;
  color: var(--color-text);
  font-size: clamp(2.25rem, 1.4rem + 3.6vw, 4rem);
  line-height: 0.95;
  text-transform: uppercase;
  overflow-wrap: anywhere;
}

.compact .banner-title {
  font-size: clamp(1.75rem, 1.3rem + 1.8vw, 2.5rem);
}

.banner-art {
  flex: none;
  width: clamp(5rem, 14vw, 10rem);
  height: auto;
  max-height: 10rem;
  object-fit: contain;
}

.compact .banner-art {
  width: clamp(3.5rem, 8vw, 5rem);
}

.banner-emblem {
  fill: rgba(255, 217, 168, 0.08);
  stroke: #f6e7d4;
  stroke-width: 5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.banner-emblem circle {
  fill: none;
}

.banner-emblem .banner-emblem-dot {
  fill: #f6e7d4;
  stroke: none;
}

@media (width <= 560px) {
  .banner {
    min-height: 0;
    padding: var(--space-4) var(--space-4) var(--space-4) var(--space-5);
  }

  .banner-art {
    width: 3.5rem;
  }
}
</style>
