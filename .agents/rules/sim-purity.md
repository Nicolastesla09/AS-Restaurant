---
trigger: glob
globs: "src/sim/**"
---

# Simulation rules (src/sim)

- Pure TypeScript only. Forbidden imports: `three`, `react`, `react-dom`, anything under `src/diorama`, `src/components`, `src/services/orderService.ts`.
- Forbidden globals: `Math.random`, `Date`, `performance`, `window`, `document`, `localStorage`, `setTimeout`, `setInterval`. `worker.ts` is the only file allowed to use `self.postMessage` / `onmessage`.
- Time advances only through `clock.ts` in fixed ticks (1 tick = 1 game-second).
- Randomness only through `rng.ts` (seeded PRNG). Keep separate named streams: `arrivals`, `orders`, `patience`. Never share a stream with rendering.
- Every exported rule has a `node:test` test in `tests/sim/`. Determinism test: run the same seed 3 times, compare JSON of the event log byte for byte.
- Dish IDs come from `src/data/menuData.ts`. Recipe step numbers come from `src/content/recipes.json`, never literals in code.
