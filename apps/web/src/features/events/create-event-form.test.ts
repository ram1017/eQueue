import { describe, expect, it } from "vitest";
import { EMPTY_CREATE_EVENT, hostEventToFormValues, parseCreateEventForm, readCreateEventValues, type CreateEventValues } from "./create-event-form";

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
  queueNow: "on",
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
        maxPartySize: 1,
        description: undefined,
        intent: "publish",
        queueOpens: "now",
        queueOpensAt: undefined,
      },
    });
  });

  it("leaves out minutes per person unless the host turned the estimate on", () => {
    const off = parseCreateEventForm({ ...valid, estimateWait: "", minPerPerson: "0" }, NOW);
    expect(off.ok && off.request.minPerPerson).toBeUndefined();
    const on = parseCreateEventForm({ ...valid, estimateWait: "on", minPerPerson: "7" }, NOW);
    expect(on.ok && on.request.minPerPerson).toBe(7);
  });

  it("opens the queue at a planned time when 'open now' is off", () => {
    const result = parseCreateEventForm({ ...valid, queueNow: "", queueDate: "2026-12-14", queueTime: "16:00" }, NOW);
    expect(result.ok && result.request).toMatchObject({ queueOpens: "scheduled", queueOpensAt: "2026-12-14T16:00:00+05:30" });
  });

  it("asks for a queue time that is in the future and not after the event starts", () => {
    const missing = parseCreateEventForm({ ...valid, queueNow: "" }, NOW);
    expect(missing).toEqual({ ok: false, errors: { queueOpensAt: "Pick when the queue opens." } });
    const past = parseCreateEventForm({ ...valid, queueNow: "", queueDate: "2026-12-14", queueTime: "15:00" }, NOW);
    expect(past).toEqual({ ok: false, errors: { queueOpensAt: "Pick a time in the future." } });
    const late = parseCreateEventForm({ ...valid, queueNow: "", queueDate: "2026-12-14", queueTime: "18:00" }, NOW);
    expect(late).toEqual({ ok: false, errors: { queueOpensAt: "The queue must open before the event starts." } });
  });

  it("ignores the queue time while 'open now' is on", () => {
    const result = parseCreateEventForm({ ...valid, queueDate: "2020-01-01", queueTime: "00:00" }, NOW);
    expect(result.ok && result.request.queueOpensAt).toBeUndefined();
  });

  it("lets the host allow as many people per booking as they want", () => {
    const allow = (maxPartySize: string) => parseCreateEventForm({ ...valid, maxPartySize }, NOW);
    for (const size of ["11", "100", "5000"]) {
      const result = allow(size);
      expect(result.ok && result.request.maxPartySize).toBe(Number(size));
    }
    // Only slips of the finger are refused.
    for (const size of ["", "2.5", "99999999999"]) expect(allow(size)).toMatchObject({ ok: false, errors: { maxPartySize: expect.any(String) } });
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
      { ...valid, name: "Ab", date: "", place: "", lat: "95", minPerPerson: "0", maxPartySize: "0", description: "x".repeat(501) },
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
    expect(values.queueNow).toBe("");
  });
});

describe("hostEventToFormValues", () => {
  it("fills the form from a saved draft, switches included", () => {
    const values = hostEventToFormValues({
      name: "Diwali mela entry",
      venue: "Fairground",
      startsAt: "2026-12-18T12:30:00.000Z",
      lat: 12.9,
      lng: 77.6,
      minPerPerson: 5,
      maxGroupSize: 5,
      description: "Gate 3",
      queueOpensAt: "2026-12-18T10:30:00.000Z",
    });
    expect(values).toMatchObject({
      name: "Diwali mela entry",
      place: "Fairground",
      date: "2026-12-18",
      time: "18:00",
      lat: "12.9",
      lng: "77.6",
      estimateWait: "on",
      minPerPerson: "5",
      maxPartySize: "5",
      description: "Gate 3",
      queueNow: "",
      queueDate: "2026-12-18",
      queueTime: "16:00",
    });
  });

  it("leaves optional parts off when the draft has none", () => {
    const values = hostEventToFormValues({ name: "X", venue: "Y", startsAt: "2026-12-18T12:30:00.000Z", maxGroupSize: 2 });
    expect(values).toMatchObject({ lat: "", lng: "", estimateWait: "", minPerPerson: "3", queueNow: "on", description: "" });
  });
});
