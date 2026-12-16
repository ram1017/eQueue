import { describe, expect, it } from "vitest";
import {
  zonedParts,
  zonedIso,
  dateKey,
  formatClock,
  formatClockParts,
  formatDayLabel,
  formatMinutes,
  formatWhen,
  formatStartsIn,
  groupByDay,
} from "./time";

// 14 Dec 2026, 15:07 in India (09:37 UTC).
const NOW = Date.UTC(2026, 11, 14, 9, 37);
const at = (day: number, hour: number, minute = 0, month = 11, year = 2026) =>
  // hour/minute given in India time (UTC+5:30)
  new Date(Date.UTC(year, month, day, hour, minute) - 5.5 * 3_600_000).toISOString();

describe("clock formatting", () => {
  it("shows India time in lowercase 12-hour form", () => {
    expect(formatClock(at(14, 17, 0))).toBe("5:00 pm");
    expect(formatClock(at(15, 6, 30))).toBe("6:30 am");
  });

  it("splits the time and the period for big numerals", () => {
    expect(formatClockParts(at(15, 6, 30))).toEqual({ time: "6:30", period: "am" });
  });
});

describe("dateKey", () => {
  it("uses the India calendar day, not UTC", () => {
    // 23:30 UTC on the 13th is already the 14th in India.
    expect(dateKey(Date.UTC(2026, 11, 13, 23, 30))).toBe("2026-12-14");
  });
});

describe("formatDayLabel", () => {
  it("names today and tomorrow", () => {
    expect(formatDayLabel(at(14, 17), NOW)).toBe("Today");
    expect(formatDayLabel(at(15, 6, 30), NOW)).toBe("Tomorrow");
  });

  it("uses weekday, day and month for other days", () => {
    expect(formatDayLabel(at(28, 11, 0, 10), NOW)).toBe("Sat 28 Nov");
    expect(formatDayLabel(at(16, 11), NOW)).toBe("Wed 16 Dec");
  });

  it("adds the year when it is not the current year", () => {
    expect(formatDayLabel(at(3, 9, 0, 0, 2027), NOW)).toBe("Sun 3 Jan 2027");
  });
});

describe("formatWhen", () => {
  it("joins the day and the clock", () => {
    expect(formatWhen(at(14, 17), NOW)).toBe("Today, 5:00 pm");
  });
});

describe("formatMinutes", () => {
  it("keeps short waits in minutes and long ones in hours", () => {
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(60)).toBe("1h");
    expect(formatMinutes(80)).toBe("1h 20m");
  });
});

describe("formatStartsIn", () => {
  it("reads naturally from minutes up to days", () => {
    expect(formatStartsIn(0)).toBe("any moment now");
    expect(formatStartsIn(-5)).toBe("any moment now");
    expect(formatStartsIn(45)).toBe("in 45 min");
    expect(formatStartsIn(80)).toBe("in 1h 20m");
    expect(formatStartsIn(24 * 60)).toBe("in 1 day");
    expect(formatStartsIn(50 * 60)).toBe("in 2 days");
  });
});

describe("groupByDay", () => {
  const items = [
    { id: "a", startsAt: at(14, 17) },
    { id: "b", startsAt: at(14, 19, 30) },
    { id: "c", startsAt: at(15, 6, 30) },
    { id: "d", startsAt: at(17, 11) },
  ];

  it("groups by calendar day in the order given", () => {
    const groups = groupByDay(items, (item) => item.startsAt, NOW);
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ["Today", ["a", "b"]],
      ["Tomorrow", ["c"]],
      ["Thu 17 Dec", ["d"]],
    ]);
  });

  it("returns no groups for no items", () => {
    expect(groupByDay([], () => at(14, 17), NOW)).toEqual([]);
  });
});

describe("zonedIso", () => {
  it("reads the typed date and time in India time", () => {
    const iso = zonedIso("2026-12-14", "17:00");
    expect(iso).toBe("2026-12-14T17:00:00+05:30");
    expect(new Date(iso!).toISOString()).toBe("2026-12-14T11:30:00.000Z");
  });

  it("rejects malformed parts", () => {
    expect(zonedIso("", "17:00")).toBeNull();
    expect(zonedIso("2026-12-14", "5pm")).toBeNull();
    expect(zonedIso("2026-13-40", "17:00")).toBeNull();
  });
});

describe("zonedParts", () => {
  it("splits an instant into the form's date and time, India time", () => {
    expect(zonedParts("2026-12-14T11:30:00.000Z")).toEqual({ date: "2026-12-14", time: "17:00" });
    expect(zonedParts("2026-12-14T19:00:00.000Z")).toEqual({ date: "2026-12-15", time: "00:30" });
  });

  it("round-trips with zonedIso", () => {
    const { date, time } = zonedParts("2026-12-20T03:30:00.000Z");
    expect(Date.parse(zonedIso(date, time)!)).toBe(Date.parse("2026-12-20T03:30:00.000Z"));
  });
});
