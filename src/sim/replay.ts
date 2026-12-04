// Replay (v5 9.1): same content, inputs and seed plus the command log reproduce the event log byte for byte.
import { createSim, type CommandLogEntry, type Sim, type SimContent } from './engine.ts';
import type { SimInputs } from './types.ts';

export type { CommandLogEntry } from './engine.ts';

/** Rebuilds a session: applies each logged command (in `seq` order) before tick `t` is processed, then runs to `untilSec`. */
export function replay(
  content: SimContent,
  inputs: SimInputs,
  seed: number,
  log: readonly CommandLogEntry[],
  untilSec: number
): Sim {
  const sim = createSim(content, inputs, seed);
  const sorted = [...log].sort((a, b) => a.seq - b.seq);
  let next = 0;
  const applyDue = () => {
    while (next < sorted.length && sorted[next].t <= sim.now) sim.command(sorted[next++].cmd);
  };
  applyDue();
  const target = sim.now + Math.max(0, untilSec - sim.now);
  while (sim.now < target) {
    sim.step(1);
    applyDue();
  }
  return sim;
}
