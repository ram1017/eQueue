import { describe, expect, it } from "vitest";
import {
  EVENT_STATUSES,
  acceptsJoins,
  acceptsNotify,
  acceptsServing,
  initialEventStatus,
  nextEventStatus,
} from "../src/event-lifecycle.ts";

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

  it("pauses a live event and resumes it", () => {
    expect(nextEventStatus("live", "pause")).toBe("paused");
    expect(nextEventStatus("paused", "resume")).toBe("live");
  });

  it("closes a saved, open, live or paused event, never a draft or a closed one", () => {
    expect(EVENT_STATUSES.filter((status) => nextEventStatus(status, "close") === "closed")).toEqual([
      "scheduled",
      "open",
      "live",
      "paused",
    ]);
  });

  it("refuses any other step", () => {
    expect(nextEventStatus("scheduled", "start")).toBeNull();
    expect(nextEventStatus("draft", "openQueue")).toBeNull();
    expect(nextEventStatus("live", "openQueue")).toBeNull();
    expect(nextEventStatus("closed", "start")).toBeNull();
    expect(nextEventStatus("open", "pause")).toBeNull();
    expect(nextEventStatus("live", "resume")).toBeNull();
    expect(nextEventStatus("closed", "resume")).toBeNull();
  });
});

describe("acceptsJoins", () => {
  it("is true while the queue is open, the event is live or paused", () => {
    expect(EVENT_STATUSES.filter(acceptsJoins)).toEqual(["open", "live", "paused"]);
  });
});

describe("acceptsServing", () => {
  it("is true only while live", () => {
    expect(EVENT_STATUSES.filter(acceptsServing)).toEqual(["live"]);
  });
});

describe("acceptsNotify", () => {
  it("is true only for a saved event whose queue is not open yet", () => {
    expect(EVENT_STATUSES.filter(acceptsNotify)).toEqual(["scheduled"]);
  });
});
