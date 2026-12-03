// Bridge between the render loop and the simulation Web Worker (plan 6.2, 8.1).
// The main thread sends `advance {realDtMs}` every frame; the worker answers with snapshots (at most 10 per second)
// and events. The bridge keeps the last two snapshots, blends between them and exposes events once.
// The bridge never reads the sim's RNG and never calls Math.random: visuals use src/diorama/visualRng.ts.
import type { WorkerIn, WorkerOut } from '../sim/worker.ts';
import type { SimCommand, SimEvent, SimInputs, SimReport, SimSnapshot } from '../sim/types.ts';
import type { SimContent } from '../sim/engine.ts';

/** A frame longer than this (tab switch, breakpoint) is treated as this long so game time never jumps. */
export const MAX_ADVANCE_MS = 100;

const MAX_QUEUED_EVENTS = 2000;

export function clampDt(realDtMs: number): number {
  if (!Number.isFinite(realDtMs) || realDtMs <= 0) return 0;
  return Math.min(realDtMs, MAX_ADVANCE_MS);
}

export interface SnapshotSample {
  from: SimSnapshot;
  to: SimSnapshot;
  /** 0 = still showing `from`, 1 = fully at `to`. */
  alpha: number;
  /** Game-second the blend represents (between from.now and to.now). */
  gameNow: number;
}

/** Keeps the last two snapshots with the wall-clock time they arrived and blends over one arrival interval. */
export class SnapshotBuffer {
  private from: SimSnapshot | null = null;
  private to: SimSnapshot | null = null;
  private fromAt = 0;
  private toAt = 0;

  push(snapshot: SimSnapshot, wallMs: number): void {
    this.from = this.to ?? snapshot;
    this.fromAt = this.to ? this.toAt : wallMs;
    this.to = snapshot;
    this.toAt = wallMs;
  }

  get latest(): SimSnapshot | null {
    return this.to;
  }

  get hasData(): boolean {
    return this.to !== null;
  }

  /** The blend factor is time since the newest snapshot over the previous arrival gap, so what you see lags by one gap. */
  sample(wallMs: number): SnapshotSample | null {
    if (!this.to || !this.from) return null;
    const gap = Math.max(1, this.toAt - this.fromAt);
    const alpha = this.from === this.to ? 1 : Math.min(1, Math.max(0, (wallMs - this.toAt) / gap));
    return { from: this.from, to: this.to, alpha, gameNow: this.from.now + (this.to.now - this.from.now) * alpha };
  }
}

/** The part of Worker the bridge uses; tests pass a fake. */
export interface WorkerLike {
  postMessage(message: WorkerIn): void;
  onmessage: ((e: { data: WorkerOut }) => void) | null;
  terminate(): void;
}

export interface BridgeOptions {
  worker?: WorkerLike;
  now?: () => number;
  /** Document-like object whose `hidden` flag pauses advancing; defaults to the global document. */
  visibility?: { readonly hidden: boolean };
}

export interface SimBridge {
  start(content: SimContent, inputs: SimInputs, seed: number): void;
  command(command: SimCommand): void;
  setSpeed(speed: number): void;
  /** Called once per frame with the real elapsed time; ignored while the tab is hidden. */
  advance(realDtMs: number): void;
  /** Runs `gameSec` game-seconds at once (dev hook, tests and "skip to the end"); not clamped like `advance`. */
  fastForward(gameSec: number): void;
  readonly speed: number;
  sample(wallMs?: number): SnapshotSample | null;
  readonly latest: SimSnapshot | null;
  /** Events received since the last call (each event is returned once). */
  drainEvents(): SimEvent[];
  onEvents(fn: (events: SimEvent[]) => void): () => void;
  onSnapshot(fn: (snapshot: SimSnapshot) => void): () => void;
  /** Asks the worker for the report of this session so far. */
  requestReport(): Promise<SimReport>;
  readonly paused: boolean;
  readonly ready: boolean;
  readonly error: string | null;
  dispose(): void;
}

export function createBridge(options: BridgeOptions = {}): SimBridge {
  const now = options.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : 0));
  const worker: WorkerLike =
    options.worker ?? (new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike);
  const vis = options.visibility ?? (typeof document !== 'undefined' ? document : undefined);
  const buffer = new SnapshotBuffer();
  const eventListeners = new Set<(e: SimEvent[]) => void>();
  const snapshotListeners = new Set<(s: SimSnapshot) => void>();
  let queued: SimEvent[] = [];
  let ready = false;
  let error: string | null = null;
  let disposed = false;
  let speed = 15;
  let reportWaiters: Array<(r: SimReport) => void> = [];

  worker.onmessage = (e) => {
    if (disposed) return;
    const m = e.data;
    switch (m.type) {
      case 'ready':
        ready = true;
        break;
      case 'snapshot':
        buffer.push(m.snapshot, now());
        for (const fn of snapshotListeners) fn(m.snapshot);
        break;
      case 'events':
        queued.push(...m.events);
        if (queued.length > MAX_QUEUED_EVENTS) queued = queued.slice(-MAX_QUEUED_EVENTS);
        for (const fn of eventListeners) fn(m.events);
        break;
      case 'error':
        error = m.message;
        break;
      case 'report': {
        const waiters = reportWaiters;
        reportWaiters = [];
        for (const w of waiters) w(m.report);
        break;
      }
    }
  };

  return {
    start(content, inputs, seed) {
      worker.postMessage({ type: 'init', content, inputs, seed });
    },
    command(command) {
      worker.postMessage({ type: 'command', command });
    },
    setSpeed(next) {
      speed = next;
      worker.postMessage({ type: 'set_speed', speed: next });
    },
    get speed() {
      return speed;
    },
    fastForward(gameSec) {
      if (!(gameSec > 0) || speed <= 0) return;
      // The worker turns real milliseconds into whole game-seconds at the current speed, at most 3600 per message.
      let left = gameSec;
      while (left > 0) {
        const chunk = Math.min(left, 3000);
        worker.postMessage({ type: 'advance', realDtMs: (chunk / speed) * 1000 + 1 });
        left -= chunk;
      }
    },
    advance(realDtMs) {
      if (vis?.hidden) return; // paused while the tab is hidden: game time does not run
      const dt = clampDt(realDtMs);
      if (dt > 0) worker.postMessage({ type: 'advance', realDtMs: dt });
    },
    requestReport() {
      return new Promise<SimReport>((resolve) => {
        reportWaiters.push(resolve);
        worker.postMessage({ type: 'report' });
      });
    },
    sample: (wallMs) => buffer.sample(wallMs ?? now()),
    get latest() {
      return buffer.latest;
    },
    drainEvents() {
      const out = queued;
      queued = [];
      return out;
    },
    onEvents(fn) {
      eventListeners.add(fn);
      return () => eventListeners.delete(fn);
    },
    onSnapshot(fn) {
      snapshotListeners.add(fn);
      return () => snapshotListeners.delete(fn);
    },
    get paused() {
      return vis?.hidden ?? false;
    },
    get ready() {
      return ready;
    },
    get error() {
      return error;
    },
    dispose() {
      disposed = true;
      worker.terminate();
    },
  };
}
