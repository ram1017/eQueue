import Link from "next/link";
import type { TicketData, WithClassName } from "@/types";
import { Chip } from "./chip";

export type TicketProps = Omit<TicketData, "id"> & WithClassName;

/** Ticket-style card: details and a badge on the left, one big figure on the right behind a perforated edge. */
export function Ticket({ title, subtitle, figure, figureCaption, badge, highlighted, href, className = "" }: TicketProps) {
  const surface = highlighted
    ? "border-lime/45 bg-gradient-to-br from-lime/15 to-mint/5 shadow-[0_0_44px_-14px] shadow-lime/50"
    : "border-line bg-gradient-to-br from-white/[0.055] to-white/[0.015] shadow-lg shadow-black/10";
  const interactive = href
    ? "hover:-translate-y-0.5 hover:border-lime/40 hover:shadow-xl hover:shadow-black/30 motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
    : "";
  const classes = `group relative flex h-full min-h-24 items-stretch justify-between gap-4 overflow-hidden rounded-2xl border p-4
    transition duration-300 motion-reduce:transition-none ${surface} ${interactive} ${className}`;

  const content = (
    <>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-bold text-text">{title}</h3>
        <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
        {badge && (
          <Chip tone={badge.tone} pulse={badge.pulse} className="mt-2.5">
            {badge.label}
          </Chip>
        )}
      </div>
      {/* Perforated edge: dashed divider with a notch cut into the card at both ends. */}
      <div
        className="relative -my-4 flex min-w-24 flex-col items-end justify-center border-l border-dashed border-line py-4 pl-4 text-right
          before:absolute before:-top-2 before:-left-2 before:size-4 before:rounded-full before:border before:border-line before:bg-bg
          after:absolute after:-bottom-2 after:-left-2 after:size-4 after:rounded-full after:border after:border-line after:bg-bg"
      >
        <strong className="font-display text-3xl leading-none font-medium tracking-tight text-lime-soft">{figure}</strong>
        <span className="mt-1.5 text-xs text-muted">{figureCaption}</span>
      </div>
    </>
  );

  return href ? (
    <Link href={href} className={classes}>
      {content}
    </Link>
  ) : (
    <div className={classes}>{content}</div>
  );
}
