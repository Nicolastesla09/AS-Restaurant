---
trigger: glob
globs: "src/sim/**"
---

# Simulation rules (src/sim)

- Pure TypeScript only. Forbidden imports: `three`, `react`, `react-dom`, anything under `src/diorama`, `src/components`, `src/services/orderService.ts`.
- Forbidden globals: `Math.random`, `Date`, `performance`, `window`, `document`, `localStorage`, `setTimeout`, `setInterval`. `worker.ts` is the only file allowed to use `self.postMessage` / `onmessage`.
- Time advances only through `clock.ts` in fixed ticks (1 tick = 1 game-second).
- Randomness only through `rng.ts` (seeded PRNG). Keep separate named streams: `arrivals`, `orders`, `patience`, `dialogue`, `seating`, `player`. A new feature that needs randomness gets its own stream so existing streams never shift. Never share a stream with rendering.
- Player input reaches the sim only as `SimCommand`s (`take_control`, `release_control`, `spawn_player_guest`, `player`, `rotate_now`, …), applied between ticks at `clock.now` and recorded in the command log. `replay(content, inputs, seed, commandLog, untilSec)` must reproduce the event log byte for byte. Speed, camera and UI state are never commands.
- Every player action is validated inside the sim (reject with `player_action_rejected` and a `RejectReason`, no state change) and, when accepted, starts work through the same code path as the AI scheduler. Auto-assist timers count game-seconds, never wall time.
- Every exported rule has a `node:test` test in `tests/sim/`. Determinism test: run the same seed 3 times, compare JSON of the event log byte for byte. Replay test: a session with player commands, replayed from its command log, gives the same event log.
- Display names are data (`src/content/staff.json`, passed in as `SimContent.staff`); the sim never hard-codes "Loan Anh", "Son" or any other person's name, including in report detail sentences.
- Dish IDs come from `src/data/menuData.ts`. Recipe step numbers come from `src/content/recipes.json`, never literals in code.
