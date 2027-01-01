import { describe, expect, it } from "vitest";
import { dateKey, formatClock, formatDayLabel, formatMinutes, formatStartsIn, formatWhen, groupByDay } from "./time";

// 14 Dec 2026, 15:07 in India (09:37 UTC).
const NOW = Date.UTC(2026, 11, 14, 9, 37);
/** An India time as an ISO instant. */
const at = (day: number, hour: number, minute = 0, month = 11, year = 2026) =>
  new Date(Date.UTC(year, month, day, hour, minute) - 5.5 * 3_600_000).toISOString();

describe("time in India", () => {
  it.each([
    [at(14, 17), "5:00 pm"],
    [at(15, 6, 30), "6:30 am"],
    [at(14, 0, 5), "12:05 am"],
    [at(14, 12), "12:00 pm"],
    ["2026-12-14T17:00:00+05:30", "5:00 pm"],
  ])("%s -> %s", (iso, expected) => {
    expect(formatClock(iso)).toBe(expected);
  });

  it("uses the India calendar day, not UTC", () => {
    // 23:30 UTC on the 13th is already the 14th in India.
    expect(dateKey(Date.UTC(2026, 11, 13, 23, 30))).toBe("2026-12-14");
  });

  it("names today and tomorrow, then weekday, day and month; the year only when it differs", () => {
    expect(formatDayLabel(at(14, 17), NOW)).toBe("Today");
    expect(formatDayLabel(at(15, 6, 30), NOW)).toBe("Tomorrow");
    expect(formatDayLabel(at(28, 11, 0, 10), NOW)).toBe("Sat 28 Nov");
    expect(formatDayLabel(at(3, 9, 0, 0, 2027), NOW)).toBe("Sun 3 Jan 2027");
    expect(formatWhen(at(14, 17), NOW)).toBe("Today, 5:00 pm");
  });

  it("says the same as the web's formatter for every month", () => {
    const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
    for (let month = 0; month < 12; month++) {
      const iso = at(10, 9, 0, month, 2026);
      const get = (type: string) => parts.formatToParts(new Date(iso)).find((part) => part.type === type)?.value;
      expect(formatDayLabel(iso, Date.UTC(2026, 5, 20))).toBe(`${get("weekday")} ${get("day")} ${get("month")}`);
    }
  });
});

describe("formatMinutes", () => {
  it("keeps short waits in minutes and long ones in hours", () => {
    expect([45, 60, 80].map(formatMinutes)).toEqual(["45 min", "1h", "1h 20m"]);
  });
});

describe("formatStartsIn", () => {
  it("reads naturally from minutes up to days", () => {
    expect([-5, 0, 45, 80, 24 * 60, 50 * 60].map(formatStartsIn)).toEqual([
      "any moment now",
      "any moment now",
      "in 45 min",
      "in 1h 20m",
      "in 1 day",
      "in 2 days",
    ]);
  });
});

describe("groupByDay", () => {
  it("groups by calendar day in the order given", () => {
    const items = [at(14, 17), at(14, 19, 30), at(15, 6, 30), at(17, 11)];
    expect(groupByDay(items, (iso) => iso, NOW).map((group) => [group.label, group.items.length])).toEqual([
      ["Today", 2],
      ["Tomorrow", 1],
      ["Thu 17 Dec", 1],
    ]);
  });
});
