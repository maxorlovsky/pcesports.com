import type { Ref } from 'vue';

/**
 * The revealed teams of the cards shown under `root`, for "Hide teams": how many sides are open, and closing them all.
 * Only the sides shown count: a card the page hides keeps its teams open for when it shows again. The page calls
 * `countRevealed` on every toggle (it doesn't bubble: listen in the capture phase) and after showing or hiding cards.
 */
export function useRevealed(root: Ref<HTMLElement | null>) {
  const revealed = ref(0);
  const shownOpenSides = () => [...(root.value?.querySelectorAll<HTMLDetailsElement>('details.side[open]') ?? [])]
    .filter((side) => side.getClientRects().length > 0);
  const countRevealed = () => {
    revealed.value = shownOpenSides().length;
  };
  const hideTeams = () => {
    shownOpenSides().forEach((side) => {
      side.open = false;
    });
    countRevealed();
  };
  // A side opened before the script ran counts too
  onMounted(countRevealed);
  return { revealed: readonly(revealed), countRevealed, hideTeams };
}
