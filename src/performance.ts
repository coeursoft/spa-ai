import { Framework } from './constants.js';
import type { FrameworkName } from './types.js';

const COMMON = `Performance rules:
- Leaks: clean up timers, event listeners, subscriptions, observers and pending requests when their owner is removed.
- Renders: do not use effects to compute values that can be derived, give list items stable keys, and never let state
  updates trigger each other.
- CPU: compute view data only when its inputs change, debounce frequent input, and paginate or virtualize long lists.
- Network and loading: never request the same data twice at once, load pages on demand, and bound in-memory caches.`;

const BY_FRAMEWORK: Record<FrameworkName, string> = {
  [Framework.React]: `React: check every effect's dependencies and return its cleanup. Do not create objects or functions
that break memoization on each render, and keep state as close to where it is used as possible.`,
  [Framework.Svelte]: `Svelte: use $derived for computed values, keep $effect for side effects and return its cleanup,
and use $state.raw for large data that is replaced, not mutated.`,
  [Framework.Solid]: `Solid: use createMemo for computed values, onCleanup in effects, <For> for lists, and do not
destructure props, which loses reactivity.`,
  [Framework.Dioxus]: `Dioxus: use use_memo for computed values, never write a signal that the same effect or memo reads,
give list items a stable key, read signals as low in the tree as possible, and do not clone large data on each render.`,
  [Framework.Angular]: `Angular: use OnPush change detection, signals and computed, track in @for, and end subscriptions
with takeUntilDestroyed or the async pipe. Do not call costly functions from templates.`,
};

export const performanceRules = (framework: FrameworkName): string => {
  return `${COMMON}\n${BY_FRAMEWORK[framework]}`;
};
