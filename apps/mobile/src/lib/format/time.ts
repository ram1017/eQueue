import type { IsoDateTime } from "@equeue/contracts";

/**
 * Dates and waits in the web's words (apps/web/src/lib/format/time.ts). Events are physical places, so times show in
 * India time, not the phone's. India has no daylight saving, so one fixed offset is exact; adding it by hand gives the
 * same text on every phone, where the built-in formatter depends on the phone's own language data.
 */
const APP_UTC_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];

export type DayGroup<T> = { key: string; label: string; items: T[] };

/** The same instant moved by the offset, so the UTC getters read India time. */
function inIndia(value: IsoDateTime | number): Date {
  return new Date(new Date(value).getTime() + APP_UTC_OFFSET_MS);
}

/** "5:00 pm" */
export function formatClock(iso: IsoDateTime): string {
  const date = inIndia(iso);
  const hour = date.getUTCHours();
  const minute = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? "am" : "pm"}`;
}

/** Calendar day in India as yyyy-mm-dd. Accepts an ISO string or epoch milliseconds. */
export function dateKey(value: IsoDateTime | number): string {
  return inIndia(value).toISOString().slice(0, 10);
}

/** "Today", "Tomorrow", otherwise "Sat 14 Dec" (with the year when it is not this year). */
export function formatDayLabel(iso: IsoDateTime, nowMs: number): string {
  const key = dateKey(iso);
  const today = dateKey(nowMs);
  if (key === today) return "Today";
  if (key === dateKey(nowMs + DAY_MS)) return "Tomorrow";
  const date = inIndia(iso);
  const label = `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
  return key.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${key.slice(0, 4)}`;
}

/** "Today, 5:00 pm" */
export function formatWhen(iso: IsoDateTime, nowMs: number): string {
  return `${formatDayLabel(iso, nowMs)}, ${formatClock(iso)}`;
}

/** 45 -> "45 min", 80 -> "1h 20m", 120 -> "2h" */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

/** 0 -> "any moment now", 45 -> "in 45 min", 80 -> "in 1h 20m", 3000 -> "in 2 days" */
export function formatStartsIn(minutes: number): string {
  if (minutes <= 0) return "any moment now";
  if (minutes < 24 * 60) return `in ${formatMinutes(minutes)}`;
  const days = Math.floor(minutes / (24 * 60));
  return `in ${days} ${days === 1 ? "day" : "days"}`;
}

/** Groups items by calendar day, keeping the order of first appearance. */
export function groupByDay<T>(items: readonly T[], getIso: (item: T) => IsoDateTime, nowMs: number): DayGroup<T>[] {
  const groups = new Map<string, DayGroup<T>>();
  for (const item of items) {
    const iso = getIso(item);
    const key = dateKey(iso);
    const group = groups.get(key) ?? { key, label: formatDayLabel(iso, nowMs), items: [] };
    groups.set(key, group);
    group.items.push(item);
  }
  return [...groups.values()];
}
