import { describe, expect, it } from "vitest";
import { buildMockData } from "@/lib/api/mocks/data";
import { selectBookings, selectDiscover } from "@/lib/api/mocks/queries";
import { bookingToTicket, discoverToCard, groupHostedEvents, hostEventToTicket } from "./view-models";

const NOW = Date.UTC(2026, 11, 14, 9, 37); // 15:07 in India
const data = buildMockData(NOW);
const find = (tab: "upcoming" | "past", name: string) => {
  const booking = selectBookings(data, tab).find((b) => b.event.name === name);
  if (!booking) throw new Error(`fixture missing: ${name}`);
  return booking;
};

describe("bookingToTicket", () => {
  it("upcoming: position, wait and start time, with a Live chip when highlighted", () => {
    const ticket = bookingToTicket(find("upcoming", "Evening Aarti"), { tab: "upcoming", nowMs: NOW, highlighted: true });
    expect(ticket).toMatchObject({
      title: "Evening Aarti",
      figure: "37",
      figureCaption: "ahead · ~45 min",
      badge: { label: "Live", tone: "lime", pulse: true },
      highlighted: true,
    });
    expect(ticket.subtitle).toMatch(/^Main Hall · Today, \d{1,2}:\d{2} (am|pm)$/);
    expect(ticket.href).toBe(`/queue/${find("upcoming", "Evening Aarti").id}`);
  });

  it("upcoming: a plain Waiting chip when not highlighted", () => {
    const ticket = bookingToTicket(find("upcoming", "Cloud kitchen pickup"), { tab: "upcoming", nowMs: NOW });
    expect(ticket.badge).toEqual({ label: "Waiting", tone: "neutral" });
    expect(ticket.figure).toBe("4");
  });

  it("upcoming for later: shows the start time and the reminder state", () => {
    const withReminder = bookingToTicket(find("upcoming", "Temple darshan"), { tab: "upcoming", nowMs: NOW });
    expect(withReminder).toMatchObject({ figure: "6:30", figureCaption: "am", badge: { label: "Reminder on", tone: "ok" } });
    const without = bookingToTicket(find("upcoming", "Food festival entry"), { tab: "upcoming", nowMs: NOW });
    expect(without.badge).toEqual({ label: "Reminder off", tone: "neutral" });
  });

  it("called: a pulsing 'Your turn' ticket that always stands out", () => {
    const called = { ...find("upcoming", "Evening Aarti"), status: "called" as const, ahead: 0 };
    const ticket = bookingToTicket(called, { tab: "upcoming", nowMs: NOW });
    expect(ticket).toMatchObject({ figure: "Now", highlighted: true, badge: { label: "Your turn", pulse: true } });
  });

  it("past: outcome figure, caption and tone per status, no link", () => {
    const [served, noShow] = selectBookings(data, "past").map((b) => bookingToTicket(b, { tab: "past", nowMs: NOW }));
    expect(served).toMatchObject({ figure: "✓", figureCaption: "served", badge: { label: "Served", tone: "ok" } });
    expect(noShow).toMatchObject({ figure: "–", figureCaption: "no-show", badge: { label: "No-show", tone: "alert" } });
    expect(served.href).toBeUndefined();
    expect(served.subtitle).toBe("Main Hall · Sat 28 Nov");
  });
});

describe("hostEventToTicket", () => {
  it("shows the live queue size for an open event", () => {
    const ticket = hostEventToTicket(data.hostedEvents[0], NOW);
    expect(ticket).toMatchObject({
      title: "Evening Aarti",
      subtitle: "Code XD3T2J · Today",
      figure: "142",
      figureCaption: "waiting",
      badge: { label: "Open", tone: "ok" },
    });
    expect(ticket.href).toBe(`/host/${data.hostedEvents[0].id}`);
  });

  it("shows a dash for a draft", () => {
    const ticket = hostEventToTicket(data.hostedEvents[1], NOW);
    expect(ticket).toMatchObject({ figure: "–", figureCaption: "draft", badge: { label: "Draft" } });
  });
});

describe("groupHostedEvents", () => {
  const at = (status: "open" | "paused" | "scheduled" | "draft" | "closed", day: number) => ({
    status,
    startsAt: new Date(Date.UTC(2026, 11, day)).toISOString(),
  });

  it("puts running events first, then coming up, drafts, then finished newest first, skipping empty groups", () => {
    const groups = groupHostedEvents([
      at("closed", 1), at("draft", 20), at("open", 14), at("closed", 5), at("paused", 13), at("scheduled", 18),
    ]);
    expect(groups.map((g) => g.label)).toEqual(["Live now", "Coming up", "Drafts", "Finished"]);
    expect(groups[0].events.map((e) => e.status)).toEqual(["paused", "open"]);
    expect(groups[1].events.map((e) => e.status)).toEqual(["scheduled"]);
    expect(groups[2].events.map((e) => e.status)).toEqual(["draft"]);
    expect(groups[3].events.map((e) => e.startsAt.slice(8, 10))).toEqual(["05", "01"]);
    expect(groupHostedEvents([at("draft", 2)]).map((g) => g.key)).toEqual(["drafts"]);
  });
});

describe("discoverToCard", () => {
  const [cafe, yoga] = selectDiscover(data);

  it("live event: queue size and wait, with a pulsing reason chip", () => {
    expect(discoverToCard(cafe, NOW)).toMatchObject({
      title: "Cafe table",
      href: "/e/BR3W7A",
      detail: "18 in queue · ~20 min",
      badge: { label: "Trending", tone: "ok", pulse: true },
    });
  });

  it("not started yet: when it opens, no pulse", () => {
    const card = discoverToCard(yoga, NOW);
    expect(card.subtitle).toBe("Riverside Park · Tomorrow");
    expect(card.detail).toMatch(/^Opens 6:00 am$/);
    expect(card.badge).toEqual({ label: "Nearby", tone: "neutral" });
  });
});
