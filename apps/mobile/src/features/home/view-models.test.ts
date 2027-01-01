import type { BookingSummary, DiscoverEvent } from "@equeue/contracts";
import { describe, expect, it } from "vitest";
import { bookingToTicket, discoverToCard, formatDistance, upcomingGroups } from "./view-models";

const NOW = Date.UTC(2026, 11, 14, 9, 37); // 15:07 in India
const TODAY_5PM = "2026-12-14T11:30:00.000Z";
const TOMORROW_630AM = "2026-12-15T01:00:00.000Z";

type EventPatch = Partial<BookingSummary["event"]>;
const booking = (patch: Partial<Omit<BookingSummary, "event">> = {}, event: EventPatch = {}) =>
  ({
    id: "b1",
    status: "waiting",
    partySize: 2,
    ahead: 37,
    etaMinutes: 45,
    ...patch,
    event: { id: "e1", name: "Evening Aarti", venue: "Main Hall", startsAt: TODAY_5PM, status: "live", maxGroupSize: 4, ...event },
  }) as BookingSummary;

describe("bookingToTicket", () => {
  it("live: people ahead and the wait, with a pulsing Live chip", () => {
    expect(bookingToTicket(booking(), NOW, true)).toEqual({
      id: "b1",
      title: "Evening Aarti",
      subtitle: "Main Hall · Today, 5:00 pm",
      figure: "37",
      figureCaption: "groups ahead\n~45 min",
      badge: { label: "Live", tone: "lime", pulse: true },
      highlighted: true,
    });
  });

  it("live without a known pace: no made-up wait", () => {
    expect(bookingToTicket(booking({ etaMinutes: null }), NOW).figureCaption).toBe("groups ahead");
  });

  it("queued: the place in line, no wait yet", () => {
    const ticket = bookingToTicket(booking({ ahead: 18, etaMinutes: null }, { status: "open", startsAt: TOMORROW_630AM }), NOW);
    expect(ticket).toMatchObject({
      subtitle: "Main Hall · starts Tomorrow, 6:30 am",
      figure: "#19",
      figureCaption: "in line · not started",
      badge: { label: "Queued", tone: "ok" },
      highlighted: false,
    });
  });

  it("called: a 'Your turn' ticket that always stands out", () => {
    const ticket = bookingToTicket(booking({ status: "called", ahead: 0 }), NOW);
    expect(ticket).toMatchObject({ figure: "Now", figureCaption: "your turn", highlighted: true, badge: { label: "Your turn", pulse: true } });
  });
});

describe("one person per booking", () => {
  it("counts people, not groups", () => {
    const caption = (ahead: number) => bookingToTicket(booking({ ahead, etaMinutes: null }, { maxGroupSize: 1 }), NOW).figureCaption;
    expect([12, 1].map(caption)).toEqual(["people ahead", "person ahead"]);
  });
});

describe("upcomingGroups", () => {
  it("groups by day and highlights only the very first ticket", () => {
    const groups = upcomingGroups([booking(), booking({ id: "b2" }), booking({ id: "b3" }, { startsAt: TOMORROW_630AM })], NOW);
    expect(groups.map((group) => [group.label, group.tickets.map((ticket) => ticket.highlighted)])).toEqual([
      ["Today · in queue", [true, false]],
      ["Tomorrow", [false]],
    ]);
  });

  it("does not highlight a first ticket that is not live", () => {
    expect(upcomingGroups([booking({}, { status: "open" })], NOW)[0]!.tickets[0]!.highlighted).toBe(false);
  });
});

describe("discoverToCard", () => {
  const event = (patch: Partial<DiscoverEvent>) =>
    ({ id: "e1", code: "BR3W7A", name: "Cafe table", venue: "Brew Lab", startsAt: TODAY_5PM, status: "live", inQueue: 18, estWaitMinutes: 20, maxGroupSize: 4, reason: "trending", ...patch }) as DiscoverEvent;

  it("joinable: queue size and wait, with a pulsing chip", () => {
    expect(discoverToCard(event({}), NOW)).toEqual({
      id: "e1",
      code: "BR3W7A",
      title: "Cafe table",
      subtitle: "Brew Lab · Today",
      detail: "18 groups in queue · ~20 min",
      badge: { label: "Trending", tone: "ok", pulse: true },
    });
  });

  it("nearby: how far instead of the day", () => {
    const card = discoverToCard(event({ reason: "nearby", distanceKm: 2.34 }), NOW);
    expect(card).toMatchObject({ subtitle: "Brew Lab · 2.3 km away", badge: { label: "Nearby", tone: "neutral" } });
    expect([0.04, 0.76, 1, 12.345].map(formatDistance)).toEqual(["100 m away", "800 m away", "1.0 km away", "12.3 km away"]);
  });

  it("saved: the queue is not open yet, no pulse", () => {
    const card = discoverToCard(event({ status: "scheduled", reason: "soon", startsAt: TOMORROW_630AM }), NOW);
    expect(card).toMatchObject({ detail: "Queue not open yet · starts 6:30 am", badge: { label: "Opening soon", tone: "neutral" } });
    expect(card.badge.pulse).toBeUndefined();
  });
});
