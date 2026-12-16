import { describe, expect, it } from "vitest";
import { EVENT_STATUSES, acceptsJoins, acceptsNotify, initialEventStatus, nextEventStatus } from "../src/event-lifecycle.ts";

describe("initialEventStatus", () => {
  it("draft stays a draft; publishing opens the queue now or saves it for later", () => {
    expect(initialEventStatus({ intent: "draft", queueOpens: "now" })).toBe("draft");
    expect(initialEventStatus({ intent: "publish", queueOpens: "now" })).toBe("open");
    expect(initialEventStatus({ intent: "publish", queueOpens: "scheduled" })).toBe("scheduled");
  });
});

describe("nextEventStatus", () => {
  it("goes saved -> queued -> live, one step at a time", () => {
    expect(nextEventStatus("scheduled", "openQueue")).toBe("open");
    expect(nextEventStatus("open", "start")).toBe("live");
  });

  it("refuses any other step", () => {
    expect(nextEventStatus("scheduled", "start")).toBeNull();
    expect(nextEventStatus("draft", "openQueue")).toBeNull();
    expect(nextEventStatus("live", "openQueue")).toBeNull();
    expect(nextEventStatus("closed", "start")).toBeNull();
  });
});

describe("acceptsJoins", () => {
  it("is true only while the queue is open or the event is live", () => {
    expect(EVENT_STATUSES.filter(acceptsJoins)).toEqual(["open", "live"]);
  });
});

describe("acceptsNotify", () => {
  it("is true only for a saved event whose queue is not open yet", () => {
    expect(EVENT_STATUSES.filter(acceptsNotify)).toEqual(["scheduled"]);
  });
});
