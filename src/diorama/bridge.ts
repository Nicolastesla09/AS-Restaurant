// Bridge between the render loop and the simulation Web Worker (plan 6.2, 8.1).
// The main thread sends `advance {realDtMs}` every frame; the worker answers with snapshots (at most 10 per second)
// and events. The bridge keeps the last two snapshots, blends between them and exposes events once.
// The bridge never reads the sim's RNG and never calls Math.random: visuals use src/diorama/visualRng.ts.
import type { WorkerIn, WorkerOut } from '../sim/worker.ts';
import type { SimCommand, SimEvent, SimInputs, SimReport, SimSnapshot } from '../sim/types.ts';
import type { CommandLogEntry, SimContent } from '../sim/engine.ts';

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
  /** Where the sim runs: a Worker thread, or the main thread after the fallback. Absent on test doubles (they count as a worker). */
  thread?(): 'worker' | 'main';
}

export interface BridgeOptions {
  worker?: WorkerLike;
  now?: () => number;
  /** Document-like object whose `hidden` flag pauses advancing; defaults to the global document. */
  visibility?: { readonly hidden: boolean };
}

export interface SimBridge {
  start(content: SimContent, inputs: SimInputs, seed: number, replayLog?: readonly CommandLogEntry[]): void;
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
  /** Asks the worker for every command applied in this session so far (v5 9.1). */
  requestCommandLog(): Promise<CommandLogEntry[]>;
  readonly paused: boolean;
  /** Where the sim runs (a Worker in a normal browser; the main thread only when the page may not create one). */
  readonly simThread: 'worker' | 'main';
  readonly ready: boolean;
  readonly error: string | null;
  dispose(): void;
}

/**
 * A module worker when the page may create one; otherwise (blocked by CSP, sandbox, old browser, or a worker
 * that fails to load before it says ready) the very same sim handler runs on the main thread behind the same
 * WorkerLike API. The sim is pure, so the results are identical; only the frame budget differs.
 */
export function createResilientWorker(): WorkerLike {
  const outer: WorkerLike = { postMessage, onmessage: null, terminate, thread: () => (local || localQueue ? 'main' : 'worker') };
  const log: WorkerIn[] = []; // replayed into the fallback if the worker dies before it is ready
  let real: Worker | null = null;
  let ready = false;
  let local: ((m: WorkerIn) => void) | null = null;
  let localQueue: WorkerIn[] | null = null;
  let closed = false;

  const deliver = (data: WorkerOut) => {
    if (closed) return;
    if (data.type === 'ready') ready = true;
    outer.onmessage?.({ data });
  };

  function fallBack(reason: string) {
    if (local || localQueue || closed) return;
    console.warn(`[sim] worker unavailable (${reason}); running the simulation on the main thread`);
    try {
      real?.terminate();
    } catch {
      /* ignore */
    }
    real = null;
    localQueue = [...log];
    void import('../sim/worker.ts').then((mod) => {
      // deliver asynchronously so the bridge never re-enters itself from inside postMessage
      local = mod.createWorkerHandler((m) => void Promise.resolve().then(() => deliver(m)));
      const queued = localQueue ?? [];
      localQueue = null;
      for (const m of queued) local(m);
    });
  }

  try {
    real = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });
    real.onmessage = (e: MessageEvent<WorkerOut>) => deliver(e.data);
    real.onerror = (e) => {
      if (!ready) fallBack(e.message || 'error event');
    };
    real.onmessageerror = () => {
      if (!ready) fallBack('message error');
    };
  } catch (e) {
    fallBack(e instanceof Error ? e.message : String(e));
  }

  function postMessage(message: WorkerIn) {
    if (closed) return;
    if (!ready && message.type !== 'advance' && message.type !== 'report' && message.type !== 'command_log') log.push(message);
    if (local) local(message);
    else if (localQueue) localQueue.push(message);
    else {
      try {
        real?.postMessage(message);
      } catch (e) {
        fallBack(e instanceof Error ? e.message : String(e));
      }
    }
  }
  function terminate() {
    closed = true;
    real?.terminate();
  }
  return outer;
}

export function createBridge(options: BridgeOptions = {}): SimBridge {
  const now = options.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : 0));
  const worker: WorkerLike =
    options.worker ?? createResilientWorker();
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
  let logWaiters: Array<(l: CommandLogEntry[]) => void> = [];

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
      case 'command_log': {
        const waiters = logWaiters;
        logWaiters = [];
        for (const w of waiters) w([...m.log]);
        break;
      }
      case 'report': {
        const waiters = reportWaiters;
        reportWaiters = [];
        for (const w of waiters) w(m.report);
        break;
      }
    }
  };

  return {
    start(content, inputs, seed, replayLog) {
      worker.postMessage({ type: 'init', content, inputs, seed, ...(replayLog ? { replayLog } : {}) });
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
    requestCommandLog() {
      return new Promise<CommandLogEntry[]>((resolve) => {
        logWaiters.push(resolve);
        worker.postMessage({ type: 'command_log' });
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
    get simThread() {
      return worker.thread?.() ?? 'worker';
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
