const MS_PER_MINUTE = 60_000;

/** Return a new Date `minutes` after `from`. */
export function addMinutes(from: Date, minutes: number): Date {
  from.setTime(from.getTime() + minutes * MS_PER_MINUTE);
  return from;
}

/** A hold that reaches its expiry instant is expired. */
export function hasExpired(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function minutesBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_MINUTE);
}
