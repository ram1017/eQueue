import { describe, expect, it } from "vitest";
import type { BookingSummary, BookingTab, DiscoverEvent } from "@equeue/contracts";
import { buildFixtures } from "@/test/fixtures";
import { bookingToTicket, discoverToCard, formatDistance, groupHostedEvents, hostEventToTicket } from "./view-models";

const NOW = Date.UTC(2026, 11, 14, 9, 37); // 15:07 in India
const data = buildFixtures(NOW);

const ACTIVE = new Set(["waiting", "called"]);
const byStart = (a: BookingSummary, b: BookingSummary) => Date.parse(a.event.startsAt) - Date.parse(b.event.startsAt);
/** The fixture bookings as `GET /me/bookings?tab=` orders them. */
function selectBookings(tab: BookingTab): BookingSummary[] {
  return tab === "upcoming"
    ? data.bookings.filter((b) => ACTIVE.has(b.status)).sort(byStart)
    : data.bookings.filter((b) => !ACTIVE.has(b.status)).sort((a, b) => byStart(b, a));
}
const find = (tab: "upcoming" | "past", name: string) => {
  const booking = selectBookings(tab).find((b) => b.event.name === name);
  if (!booking) throw new Error(`fixture missing: ${name}`);
  return booking;
};

describe("bookingToTicket", () => {
  it("live: people ahead and the wait, with a pulsing Live chip", () => {
    const ticket = bookingToTicket(find("upcoming", "Evening Aarti"), { tab: "upcoming", nowMs: NOW, highlighted: true });
    expect(ticket).toMatchObject({
      title: "Evening Aarti",
      figure: "37",
      figureCaption: "groups ahead\n~45 min",
      badge: { label: "Live", tone: "lime", pulse: true },
      highlighted: true,
    });
    expect(ticket.subtitle).toMatch(/^Main Hall · Today, \d{1,2}:\d{2} (am|pm)$/);
    expect(ticket.href).toBe(`/queue/${find("upcoming", "Evening Aarti").id}`);
  });

  it("live without a known pace: no made-up wait", () => {
    const booking = { ...find("upcoming", "Evening Aarti"), etaMinutes: null };
    expect(bookingToTicket(booking, { tab: "upcoming", nowMs: NOW }).figureCaption).toBe("groups ahead");
  });

  it("queued: your place in line, no wait yet, a Queued chip", () => {
    const ticket = bookingToTicket(find("upcoming", "Temple darshan"), { tab: "upcoming", nowMs: NOW });
    expect(ticket).toMatchObject({
      figure: "#19",
      figureCaption: "in line · not started",
      badge: { label: "Queued", tone: "ok" },
    });
    expect(ticket.subtitle).toMatch(/^Gate 2 · starts Tomorrow, 6:30 am$/);
  });

  it("called: a pulsing 'Your turn' ticket that always stands out", () => {
    const called = { ...find("upcoming", "Evening Aarti"), status: "called" as const, ahead: 0 };
    const ticket = bookingToTicket(called, { tab: "upcoming", nowMs: NOW });
    expect(ticket).toMatchObject({ figure: "Now", highlighted: true, badge: { label: "Your turn", pulse: true } });
  });

  it("past: outcome figure, caption and tone per status, no link", () => {
    const [served, noShow] = selectBookings("past").map((b) => bookingToTicket(b, { tab: "past", nowMs: NOW }));
    expect(served).toMatchObject({ figure: "✓", figureCaption: "served", badge: { label: "Served", tone: "ok" } });
    expect(noShow).toMatchObject({ figure: "–", figureCaption: "no-show", badge: { label: "No-show", tone: "alert" } });
    expect(served.href).toBeUndefined();
    expect(served.subtitle).toBe("Main Hall · Sat 28 Nov");
  });
});

describe("hostEventToTicket", () => {
  const hosted = (name: string) => data.hostedEvents.find((e) => e.name === name)!;

  it("live: queue size and a pulsing Live chip, opens the host page", () => {
    const aarti = hosted("Evening Aarti");
    const ticket = hostEventToTicket(aarti, NOW);
    expect(ticket).toMatchObject({
      title: "Evening Aarti",
      subtitle: "Code XD3T2J · Today",
      figure: "142",
      figureCaption: "waiting",
      badge: { label: "Live", tone: "lime", pulse: true },
    });
    expect(ticket.href).toBe(`/host/${aarti.id}`);
  });

  it("queued: people waiting, not served yet", () => {
    const ticket = hostEventToTicket(hosted("Community health camp"), NOW);
    expect(ticket).toMatchObject({ figure: "9", figureCaption: "waiting", badge: { label: "Queued", tone: "ok" } });
  });

  it("saved: the queue is not open yet", () => {
    const ticket = hostEventToTicket(hosted("Sunday book swap"), NOW);
    expect(ticket).toMatchObject({ figure: "–", figureCaption: "not open", badge: { label: "Saved", tone: "neutral" } });
  });

  it("draft: opens the form to finish it", () => {
    const draft = hosted("Diwali mela entry");
    const ticket = hostEventToTicket(draft, NOW);
    expect(ticket).toMatchObject({ figure: "–", figureCaption: "draft", badge: { label: "Draft" } });
    expect(ticket.href).toBe(`/events/${draft.id}/edit`);
  });
});

describe("one person per booking", () => {
  it("counts people, not groups", () => {
    const aarti = find("upcoming", "Evening Aarti");
    const caption = (ahead: number) =>
      bookingToTicket({ ...aarti, ahead, etaMinutes: null, event: { ...aarti.event, maxGroupSize: 1 } }, { tab: "upcoming", nowMs: NOW }).figureCaption;
    expect([12, 1].map(caption)).toEqual(["people ahead", "person ahead"]);
  });
});

describe("groupHostedEvents", () => {
  const at = (status: "live" | "open" | "paused" | "scheduled" | "draft" | "closed", day: number) => ({
    status,
    startsAt: new Date(Date.UTC(2026, 11, day)).toISOString(),
  });

  it("Live, Queued, Saved, Drafts, then Finished newest first, skipping empty groups", () => {
    const groups = groupHostedEvents([
      at("closed", 1), at("draft", 20), at("open", 14), at("closed", 5), at("paused", 13), at("scheduled", 18), at("live", 12),
    ]);
    expect(groups.map((g) => g.label)).toEqual(["Live", "Queued", "Saved", "Drafts", "Finished"]);
    expect(groups[0].events.map((e) => e.status)).toEqual(["live", "paused"]);
    expect(groups[1].events.map((e) => e.status)).toEqual(["open"]);
    expect(groups[2].events.map((e) => e.status)).toEqual(["scheduled"]);
    expect(groups[3].events.map((e) => e.status)).toEqual(["draft"]);
    expect(groups[4].events.map((e) => e.startsAt.slice(8, 10))).toEqual(["05", "01"]);
    expect(groupHostedEvents([at("draft", 2)]).map((g) => g.key)).toEqual(["drafts"]);
  });
});

describe("discoverToCard", () => {
  const named = (name: string, reason: DiscoverEvent["reason"]): DiscoverEvent => ({ ...data.events.find((e) => e.name === name)!, reason });
  const cafe = named("Cafe table", "trending");
  const yoga = named("Sunrise yoga", "nearby");

  it("live event: queue size and wait, with a pulsing reason chip", () => {
    expect(discoverToCard(cafe, NOW)).toMatchObject({
      title: "Cafe table",
      href: "/e/BR3W7A",
      detail: "18 groups in queue · ~20 min",
      badge: { label: "Trending", tone: "ok", pulse: true },
    });
  });

  it("saved: the queue is not open yet, no pulse", () => {
    const card = discoverToCard(yoga, NOW);
    expect(card.subtitle).toBe("Riverside Park · Tomorrow");
    expect(card.detail).toBe("Queue not open yet · starts 6:00 am");
    expect(card.badge).toEqual({ label: "Nearby", tone: "neutral" });
  });

  it("nearby: how far instead of the day; opening soon has its own chip", () => {
    expect(discoverToCard({ ...cafe, reason: "nearby", distanceKm: 2.34 }, NOW).subtitle).toBe("Brew Lab · 2.3 km away");
    expect(discoverToCard({ ...yoga, reason: "soon" }, NOW).badge).toEqual({ label: "Opening soon", tone: "neutral" });
  });
});

describe("formatDistance", () => {
  it("metres under 1 km (never below 100 m), km with one decimal above", () => {
    expect(formatDistance(0.04)).toBe("100 m away");
    expect(formatDistance(0.76)).toBe("800 m away");
    expect(formatDistance(1)).toBe("1.0 km away");
    expect(formatDistance(12.345)).toBe("12.3 km away");
  });
});
