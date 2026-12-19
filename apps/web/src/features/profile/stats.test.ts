import { describe, expect, it } from "vitest";
import { profileStats } from "./stats";

describe("profileStats", () => {
  it("is all zeros with no bookings", () => {
    expect(profileStats([])).toEqual({ bookings: 0, attended: 0, noShows: 0 });
  });

  it("counts every booking, the served ones and the no-shows", () => {
    const statuses = ["waiting", "called", "served", "served", "no_show", "left"] as const;
    expect(profileStats(statuses.map((status) => ({ status })))).toEqual({ bookings: 6, attended: 2, noShows: 1 });
  });
});
