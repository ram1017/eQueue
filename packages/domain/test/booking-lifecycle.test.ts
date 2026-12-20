import { describe, expect, it } from "vitest";
import { BOOKING_STATUSES, isActiveBooking, nextBookingStatus } from "../src/booking-lifecycle.ts";

describe("nextBookingStatus", () => {
  it("goes waiting -> called -> served", () => {
    expect(nextBookingStatus("waiting", "call")).toBe("called");
    expect(nextBookingStatus("called", "serve")).toBe("served");
  });

  it("cannot serve someone who was never called, or call someone twice", () => {
    expect(nextBookingStatus("waiting", "serve")).toBeNull();
    expect(nextBookingStatus("called", "call")).toBeNull();
  });

  it("ends a waiting or called booking as no-show, left, or left when the event closes", () => {
    for (const status of ["waiting", "called"] as const) {
      expect(nextBookingStatus(status, "noShow")).toBe("no_show");
      expect(nextBookingStatus(status, "leave")).toBe("left");
      expect(nextBookingStatus(status, "eventClosed")).toBe("left");
    }
  });

  it("never changes a finished booking", () => {
    for (const status of ["served", "no_show", "left"] as const) {
      for (const action of ["call", "serve", "noShow", "leave", "eventClosed"] as const) {
        expect(nextBookingStatus(status, action)).toBeNull();
      }
    }
  });
});

describe("isActiveBooking", () => {
  it("is true only while waiting or called", () => {
    expect(BOOKING_STATUSES.filter(isActiveBooking)).toEqual(["waiting", "called"]);
  });
});
