// Web Worker wrapper. The main thread drives time by sending `advance` messages with the real elapsed
// milliseconds; the worker turns that into whole game-seconds at the requested speed. This file is the only
// place in src/sim that may touch postMessage / onmessage, and it needs no timers or clocks of its own.
import { createSim, type Sim, type SimContent } from './engine.ts';
import type { SimCommand, SimEvent, SimInputs, SimReport, SimSnapshot } from './types.ts';

export type WorkerIn =
  | { type: 'init'; content: SimContent; inputs: SimInputs; seed: number }
  | { type: 'command'; command: SimCommand }
  /** Game-seconds per real second; 0 pauses. */
  | { type: 'set_speed'; speed: number }
  | { type: 'advance'; realDtMs: number }
  | { type: 'report' };

export type WorkerOut =
  | { type: 'ready' }
  | { type: 'snapshot'; snapshot: SimSnapshot }
  | { type: 'events'; events: SimEvent[] }
  | { type: 'report'; report: SimReport }
  | { type: 'error'; message: string };

/** At most this many snapshots per real second. */
export const MAX_SNAPSHOTS_PER_SECOND = 10;
/** Default speed: one real minute is fifteen game-minutes (plan 6.2). */
export const DEFAULT_SPEED = 15;
const MAX_STEPS_PER_ADVANCE = 3600;

export function createWorkerHandler(post: (message: WorkerOut) => void): (message: WorkerIn) => void {
  let sim: Sim | null = null;
  let speed = DEFAULT_SPEED;
  let gameSecCarry = 0;
  let sinceSnapshotMs = 0;
  let dirty = false;

  const flushEvents = () => {
    if (!sim) return;
    const events = sim.drainEvents();
    if (events.length > 0) post({ type: 'events', events });
  };

  return (message) => {
    try {
      switch (message.type) {
        case 'init':
          sim = createSim(message.content, message.inputs, message.seed);
          gameSecCarry = 0;
          sinceSnapshotMs = 0;
          dirty = false;
          post({ type: 'ready' });
          post({ type: 'snapshot', snapshot: sim.snapshot() });
          break;
        case 'command':
          sim?.command(message.command);
          dirty = true;
          flushEvents();
          break;
        case 'set_speed':
          speed = Math.max(0, message.speed);
          break;
        case 'advance': {
          if (!sim) break;
          gameSecCarry += (Math.max(0, message.realDtMs) / 1000) * speed;
          const whole = Math.min(MAX_STEPS_PER_ADVANCE, Math.floor(gameSecCarry));
          gameSecCarry -= whole;
          if (whole > 0) sim.step(whole);
          if (whole > 0) dirty = true;
          sinceSnapshotMs += Math.max(0, message.realDtMs);
          flushEvents();
          if (dirty && sinceSnapshotMs >= 1000 / MAX_SNAPSHOTS_PER_SECOND) {
            post({ type: 'snapshot', snapshot: sim.snapshot() });
            sinceSnapshotMs = 0;
            dirty = false;
          }
          break;
        }
        case 'report':
          if (sim) post({ type: 'report', report: sim.report() });
          break;
      }
    } catch (e) {
      post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };
}

// Worker entry: only active inside a worker scope, so importing this file elsewhere has no side effects.
const inWorkerScope = (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== undefined;
if (inWorkerScope && typeof self !== 'undefined') {
  const handle = createWorkerHandler((m) => self.postMessage(m));
  self.onmessage = (e: MessageEvent<WorkerIn>) => handle(e.data);
}
