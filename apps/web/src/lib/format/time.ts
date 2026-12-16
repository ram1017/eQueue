import type { IsoDateTime } from "@equeue/contracts";
import type { DayGroup } from "@/types";

/**
 * Events are physical places, so times show in the place's zone, not the viewer's.
 * One zone for v1; it becomes a per-event field when events outside India appear.
 * Passing it explicitly also keeps server and browser output identical (no hydration mismatch).
 */
export const APP_TIME_ZONE = "Asia/Kolkata";

const DAY_MS = 86_400_000;

const clock = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: APP_TIME_ZONE,
});
const dateKeyFormat = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: APP_TIME_ZONE,
});
const dayParts = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: APP_TIME_ZONE,
});

/** "2026-12-14T11:30:00.000Z" -> { time: "5:00", period: "pm" } */
export function formatClockParts(iso: IsoDateTime): { time: string; period: string } {
  const parts = clock.formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return { time: `${get("hour")}:${get("minute")}`, period: get("dayPeriod").toLowerCase() };
}

/** "5:00 pm" */
export function formatClock(iso: IsoDateTime): string {
  const { time, period } = formatClockParts(iso);
  return `${time} ${period}`;
}

/** Calendar day as yyyy-mm-dd in the app time zone. Accepts an ISO string or epoch milliseconds. */
export function dateKey(value: IsoDateTime | number): string {
  return dateKeyFormat.format(new Date(value));
}

/** "Today", "Tomorrow", otherwise "Sat 14 Dec" (with the year when it is not this year). */
export function formatDayLabel(iso: IsoDateTime, nowMs: number): string {
  const key = dateKey(iso);
  const today = dateKey(nowMs);
  if (key === today) return "Today";
  if (key === dateKey(nowMs + DAY_MS)) return "Tomorrow";
  // Built from parts: the locale's own pattern puts a comma after the weekday only when the year is shown.
  const parts = dayParts.formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const label = `${get("weekday")} ${get("day")} ${get("month")}`;
  return key.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${get("year")}`;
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
  if (minutes < 60) return `in ${minutes} min`;
  if (minutes < 24 * 60) return `in ${formatMinutes(minutes)}`;
  const days = Math.floor(minutes / (24 * 60));
  return `in ${days} ${days === 1 ? "day" : "days"}`;
}

/** Groups items by calendar day, keeping the order of first appearance. */
export function groupByDay<T>(
  items: readonly T[],
  getIso: (item: T) => IsoDateTime,
  nowMs: number,
): DayGroup<T>[] {
  const groups = new Map<string, DayGroup<T>>();
  for (const item of items) {
    const iso = getIso(item);
    const key = dateKey(iso);
    let group = groups.get(key);
    if (!group) {
      group = { key, label: formatDayLabel(iso, nowMs), items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()];
}

/** UTC offset of `APP_TIME_ZONE`. India has no daylight saving, so one fixed offset is exact. */
const APP_UTC_OFFSET = "+05:30";

/**
 * A date and time typed into the form ("2026-12-14", "17:00"), read in the event's zone.
 * "2026-12-14", "17:00" -> "2026-12-14T17:00:00+05:30". `null` when either part is malformed.
 */
export function zonedIso(date: string, time: string): IsoDateTime | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const iso = `${date}T${time}:00${APP_UTC_OFFSET}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

const formTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: APP_TIME_ZONE });

/** The reverse of `zonedIso`: an instant as the form's date and time inputs, in the event's zone. */
export function zonedParts(iso: IsoDateTime): { date: string; time: string } {
  return { date: dateKey(iso), time: formTime.format(new Date(iso)) };
}
