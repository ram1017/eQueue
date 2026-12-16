import { describe, expect, it } from "vitest";
import { EMPTY_CREATE_EVENT, parseCreateEventForm, readCreateEventValues, type CreateEventValues } from "./create-event-form";

const NOW = Date.UTC(2026, 11, 14, 9, 37); // 15:07 in India, 14 Dec 2026

const valid: CreateEventValues = {
  ...EMPTY_CREATE_EVENT,
  name: "Evening Aarti",
  date: "2026-12-14",
  time: "17:00",
  place: "Main Hall, Temple Road",
  lat: "12.9716",
  lng: "77.5946",
  estimateWait: "on",
  description: "  ",
};

describe("parseCreateEventForm", () => {
  it("builds the API request in India time, with defaults and no empty description", () => {
    const result = parseCreateEventForm(valid, NOW);
    expect(result).toEqual({
      ok: true,
      request: {
        name: "Evening Aarti",
        startsAt: "2026-12-14T17:00:00+05:30",
        place: "Main Hall, Temple Road",
        lat: 12.9716,
        lng: 77.5946,
        minPerPerson: 3,
        maxPartySize: 4,
        description: undefined,
        intent: "publish",
      },
    });
  });

  it("leaves out minutes per person unless the host turned the estimate on", () => {
    const off = parseCreateEventForm({ ...valid, estimateWait: "", minPerPerson: "0" }, NOW);
    expect(off.ok && off.request.minPerPerson).toBeUndefined();
    const on = parseCreateEventForm({ ...valid, estimateWait: "on", minPerPerson: "7" }, NOW);
    expect(on.ok && on.request.minPerPerson).toBe(7);
  });

  it("keeps a draft a draft", () => {
    const result = parseCreateEventForm({ ...valid, intent: "draft" }, NOW);
    expect(result.ok && result.request.intent).toBe("draft");
  });

  it("accepts a typed place with no pin: the text is the place", () => {
    const result = parseCreateEventForm({ ...valid, place: "Behind the old bus stand", lat: "", lng: "" }, NOW);
    expect(result.ok && result.request).toMatchObject({ place: "Behind the old bus stand", lat: undefined, lng: undefined });
  });

  it("refuses half a pin", () => {
    const result = parseCreateEventForm({ ...valid, lng: "" }, NOW);
    expect(result).toEqual({ ok: false, errors: { location: expect.stringMatching(/tap the map again/i) } });
  });

  it("refuses a start time that has passed", () => {
    const result = parseCreateEventForm({ ...valid, time: "15:00" }, NOW);
    expect(result).toEqual({ ok: false, errors: { date: "Pick a time in the future." } });
  });

  it("explains every problem field by field, the pin as 'location'", () => {
    const result = parseCreateEventForm(
      { ...valid, name: "Ab", date: "", place: "", lat: "95", minPerPerson: "0", maxPartySize: "11", description: "x".repeat(501) },
      NOW,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(
      ["date", "description", "location", "maxPartySize", "minPerPerson", "name", "place"].sort(),
    );
    expect(result.errors.location).toMatch(/tap the map again/i);
  });
});

describe("readCreateEventValues", () => {
  it("reads strings; missing fields keep their defaults", () => {
    const form = new FormData();
    form.set("name", "Book fair");
    const values = readCreateEventValues(form);
    expect(values.name).toBe("Book fair");
    expect(values.place).toBe("");
    expect(values.minPerPerson).toBe("3");
    expect(values.estimateWait).toBe("");
  });
});
