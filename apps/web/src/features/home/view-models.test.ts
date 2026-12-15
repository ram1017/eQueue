import { describe, expect, it } from "vitest";
import { buildMockData } from "@/lib/api/mocks/data";
import { selectBookings } from "@/lib/api/mocks/queries";
import { bookingToTicket, hostEventToTicket } from "./view-models";

const NOW = Date.UTC(2026, 11, 14, 9, 37); // 15:07 in India
const data = buildMockData(NOW);
const find = (tab: "upcoming" | "scheduled" | "past", name: string) => {
  const booking = selectBookings(data, tab, NOW).find((b) => b.event.name === name);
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
    expect(ticket.href).toBe(`/bookings/${find("upcoming", "Evening Aarti").id}`);
  });

  it("upcoming: a plain Waiting chip when not highlighted", () => {
    const ticket = bookingToTicket(find("upcoming", "Cloud kitchen pickup"), { tab: "upcoming", nowMs: NOW });
    expect(ticket.badge).toEqual({ label: "Waiting", tone: "neutral" });
    expect(ticket.figure).toBe("4");
  });

  it("scheduled: tells the person when to arrive and offers tracking", () => {
    const ticket = bookingToTicket(find("scheduled", "Evening Aarti"), { tab: "scheduled", nowMs: NOW });
    expect(ticket.subtitle).toMatch(/^Main Hall · arrive by \d{1,2}:\d{2} (am|pm)$/);
    expect(ticket.badge).toEqual({ label: "Track ›", tone: "lime" });
  });

  it("scheduled for later: shows the start time and the reminder state", () => {
    const withReminder = bookingToTicket(find("scheduled", "Temple darshan"), { tab: "scheduled", nowMs: NOW });
    expect(withReminder).toMatchObject({ figure: "6:30", figureCaption: "am", badge: { label: "Reminder on", tone: "ok" } });
    const without = bookingToTicket(find("scheduled", "Food festival entry"), { tab: "scheduled", nowMs: NOW });
    expect(without.badge).toEqual({ label: "Reminder off", tone: "neutral" });
  });

  it("called: a pulsing 'Your turn' ticket that always stands out", () => {
    const called = { ...find("upcoming", "Evening Aarti"), status: "called" as const, ahead: 0 };
    const ticket = bookingToTicket(called, { tab: "upcoming", nowMs: NOW });
    expect(ticket).toMatchObject({ figure: "Now", highlighted: true, badge: { label: "Your turn", pulse: true } });
  });

  it("past: outcome figure, caption and tone per status, no link", () => {
    const [served, noShow] = selectBookings(data, "past", NOW).map((b) => bookingToTicket(b, { tab: "past", nowMs: NOW }));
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
