import type { Tone } from "./common";

export type IconName =
  | "home"
  | "search"
  | "scan"
  | "clock"
  | "user"
  | "plus"
  | "check"
  | "chevron-left"
  | "chevron-right"
  | "logout"
  | "ticket"
  | "alert"
  | "wifi-off";

export type TicketBadge = {
  label: string;
  tone: Tone;
  /** Shows a pulsing dot, for live status. */
  pulse?: boolean;
};

/**
 * Everything a ticket card shows. View-models turn API data (bookings, host events)
 * into this shape so `Ticket` stays free of business rules.
 */
export type TicketData = {
  id: string;
  title: string;
  subtitle: string;
  /** The big number on the right: people ahead, a time, a tick. */
  figure: string;
  figureCaption: string;
  badge?: TicketBadge;
  /** Accent surface for the item that needs attention first. */
  highlighted?: boolean;
  href?: string;
};
