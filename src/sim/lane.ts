// Drive-thru lane: capacity, car state machine and balking.
// States: approach -> enter_lane -> queue -> order_point -> creep -> window -> exit -> despawned.
// A car waits in the creep zone after ordering and is waved to the window once its ticket is ready.
// Capacity counts cars from enter_lane to window (default 6 queued + 1 at the window).
import type { VehicleState } from './types.ts';

export interface LaneConfig {
  /** Cars that may queue behind the window; one more may stand at the window. */
  capacity: number;
  approachSec: number;
  enterSec: number;
  /** Time in the queue before the front car can step up to the order point. */
  stepUpSec: number;
  creepSec: number;
  exitSec: number;
}

export const DEFAULT_LANE_CONFIG: LaneConfig = {
  capacity: 6,
  approachSec: 8,
  enterSec: 4,
  stepUpSec: 3,
  creepSec: 6,
  exitSec: 5,
};

export type CarState = VehicleState | 'despawned';

export interface Car {
  id: string;
  guestId: string;
  /** Position in the lane, assigned when the car enters it; lower is closer to the window. */
  seq: number;
  state: CarState;
  since: number;
  ordered: boolean;
  /** The ticket is ready, so the car may be waved forward to the window. */
  ready: boolean;
  handedOff: boolean;
}

export interface LaneNotice {
  kind: 'entered' | 'balked' | 'state';
  car: Car;
}

const IN_LANE: ReadonlySet<CarState> = new Set(['enter_lane', 'queue', 'order_point', 'creep', 'window']);

export interface LaneModel {
  readonly config: LaneConfig;
  readonly cars: readonly Car[];
  spawn(id: string, guestId: string, now: number): Car;
  tick(now: number): LaneNotice[];
  occupancy(): number;
  isFull(): boolean;
  /** Car IDs from the window backwards, for cars that are in the lane. */
  order(): string[];
  carInState(state: CarState): Car | null;
  get(id: string): Car | undefined;
  markOrdered(id: string): boolean;
  markReady(id: string): boolean;
  markHandedOff(id: string): boolean;
  isLast(id: string): boolean;
  /** A car leaves the lane early (abandoned); only meaningful for the last car. */
  leave(id: string, now: number): LaneNotice[];
  setCapacity(capacity: number): void;
}

export function createLane(config: Partial<LaneConfig> = {}): LaneModel {
  const cfg: LaneConfig = { ...DEFAULT_LANE_CONFIG, ...config };
  const cars: Car[] = [];
  let nextSeq = 0;

  const inLane = () => cars.filter((c) => IN_LANE.has(c.state)).sort((a, b) => a.seq - b.seq);
  const occupancy = () => cars.filter((c) => IN_LANE.has(c.state)).length;
  const setState = (car: Car, state: CarState, now: number, out: LaneNotice[]) => {
    car.state = state;
    car.since = now;
    out.push({ kind: 'state', car });
  };

  const model: LaneModel = {
    config: cfg,
    cars,
    spawn(id, guestId, now) {
      const car: Car = { id, guestId, seq: -1, state: 'approach', since: now, ordered: false, ready: false, handedOff: false };
      cars.push(car);
      return car;
    },
    occupancy,
    isFull: () => occupancy() >= cfg.capacity + 1,
    order: () => inLane().map((c) => c.id),
    carInState: (state) => cars.find((c) => c.state === state) ?? null,
    get: (id) => cars.find((c) => c.id === id),
    markOrdered(id) {
      const car = model.get(id);
      if (!car || car.state !== 'order_point') return false;
      car.ordered = true;
      return true;
    },
    markReady(id) {
      const car = model.get(id);
      if (!car || car.state === 'exit' || car.state === 'despawned') return false;
      car.ready = true;
      return true;
    },
    markHandedOff(id) {
      const car = model.get(id);
      if (!car || car.state !== 'window') return false;
      car.handedOff = true;
      return true;
    },
    isLast(id) {
      const list = inLane();
      return list.length > 0 && list[list.length - 1].id === id;
    },
    leave(id, now) {
      const out: LaneNotice[] = [];
      const car = model.get(id);
      if (car && car.state !== 'exit' && car.state !== 'despawned') setState(car, 'exit', now, out);
      return out;
    },
    setCapacity(capacity) {
      cfg.capacity = Math.max(1, Math.floor(capacity));
    },
    tick(now) {
      const out: LaneNotice[] = [];

      // Cars on the street reach the lane entrance in the order they arrived.
      for (const car of cars.filter((c) => c.state === 'approach')) {
        if (now - car.since < cfg.approachSec) continue;
        if (model.isFull()) {
          car.state = 'despawned';
          car.since = now;
          out.push({ kind: 'balked', car });
        } else {
          car.seq = nextSeq++;
          car.state = 'enter_lane';
          car.since = now;
          out.push({ kind: 'entered', car });
        }
      }

      // Lane cars move front to back so that nobody passes the car ahead.
      for (const car of inLane()) {
        switch (car.state) {
          case 'enter_lane':
            if (now - car.since >= cfg.enterSec) setState(car, 'queue', now, out);
            break;
          case 'queue': {
            const blocked = inLane().some(
              (c) => c.seq < car.seq && (c.state === 'enter_lane' || c.state === 'queue' || c.state === 'order_point')
            );
            if (!blocked && now - car.since >= cfg.stepUpSec) setState(car, 'order_point', now, out);
            break;
          }
          case 'order_point':
            if (car.ordered) setState(car, 'creep', now, out);
            break;
          case 'creep': {
            // Cars wait in the creep zone and are waved to the window when their order is ready.
            const windowTaken = inLane().some((c) => c.state === 'window');
            if (!windowTaken && car.ready && now - car.since >= cfg.creepSec) setState(car, 'window', now, out);
            break;
          }
          case 'window':
            if (car.handedOff) setState(car, 'exit', now, out);
            break;
          default:
            break;
        }
      }

      for (const car of cars) {
        if (car.state === 'exit' && now - car.since >= cfg.exitSec) setState(car, 'despawned', now, out);
      }
      // Drop despawned cars from the active list.
      for (let i = cars.length - 1; i >= 0; i--) if (cars[i].state === 'despawned') cars.splice(i, 1);
      return out;
    },
  };
  return model;
}
