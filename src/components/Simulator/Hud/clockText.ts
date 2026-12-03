// Shop-clock arithmetic for the clock bar.

/** HH:MM plus a number of seconds, wrapped at 24 h. */
export function addSecondsToClock(hhmm: string, sec: number): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  const total = (((Number(m[1]) * 60 + Number(m[2]) + Math.round(sec / 60)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
