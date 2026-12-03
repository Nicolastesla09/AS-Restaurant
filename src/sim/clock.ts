// Integer game-seconds. One tick is one game-second. Nothing here reads the wall clock.

/** America/Phoenix is UTC-7 all year (Arizona does not observe daylight saving time). */
export const PHOENIX_UTC_OFFSET_SEC = -7 * 3600;
export const PHOENIX_TIME_ZONE = 'America/Phoenix';
/** Game day runs 10:00-21:00 (plan 6.2). */
export const GAME_DAY_START_SEC = 10 * 3600;
export const GAME_DAY_END_SEC = 21 * 3600;

export interface Clock {
  /** Game-seconds since the simulation started. */
  readonly now: number;
  /** Phoenix local seconds-of-day at game-second 0. */
  readonly startLocalSec: number;
  /** Advance exactly one game-second and return the new time. */
  tick(): number;
}

export function createClock(startLocalSec: number = GAME_DAY_START_SEC): Clock {
  let now = 0;
  return {
    get now() {
      return now;
    },
    startLocalSec,
    tick() {
      now += 1;
      return now;
    },
  };
}

/** Phoenix local seconds-of-day (0..86399) for a game-second. */
export function localSecondOfDay(startLocalSec: number, gameSec: number): number {
  const total = Math.floor(startLocalSec + gameSec);
  return ((total % 86400) + 86400) % 86400;
}

export function formatClock(secondOfDay: number): string {
  const s = ((Math.floor(secondOfDay) % 86400) + 86400) % 86400;
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatGameTime(startLocalSec: number, gameSec: number): string {
  return formatClock(localSecondOfDay(startLocalSec, gameSec));
}

export interface LocalDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday. */
  weekday: number;
}

/**
 * Convert a UTC epoch (seconds, supplied by the caller) to Phoenix local time.
 * Pure arithmetic with a fixed UTC-7 offset: no Intl, no Date, no DST.
 */
export function phoenixLocalFromUtcEpoch(epochSec: number): LocalDateTime {
  const local = Math.floor(epochSec) + PHOENIX_UTC_OFFSET_SEC;
  const days = Math.floor(local / 86400);
  const sod = local - days * 86400;
  // Civil-from-days (Howard Hinnant's algorithm).
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = month <= 2 ? y + 1 : y;
  return {
    year,
    month,
    day,
    hour: Math.floor(sod / 3600),
    minute: Math.floor((sod % 3600) / 60),
    second: sod % 60,
    weekday: (((days + 4) % 7) + 7) % 7,
  };
}
