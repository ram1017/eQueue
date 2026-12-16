import Link from "next/link";
import { Chip } from "@/components/ui/chip";
import { getDiscoverEvents, getRequestTime } from "@/lib/api";
import { staggerStyle } from "@/lib/ui/stagger";
import { discoverToCard, type DiscoverCard } from "./view-models";

/**
 * "A queue you don't want to miss": trending and nearby events, separate from the tabs.
 * Phones swipe a row (the next card peeks in); from a wide container it becomes a 3-column grid.
 * Hidden when there is nothing to suggest.
 */
export async function DiscoverSection() {
  const [events, nowMs] = await Promise.all([getDiscoverEvents(), getRequestTime()]);
  if (events.length === 0) return null;
  const cards = events.map((event) => discoverToCard(event, nowMs));

  return (
    <section aria-labelledby="discover-title" className="@container">
      <h2 id="discover-title" className="font-display text-xl font-semibold tracking-tight">
        A queue you don&apos;t want to miss
      </h2>
      <p className="mt-1 text-sm text-muted">Trending and happening near you.</p>

      <ul className="no-scrollbar -mx-4 mt-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0 @2xl:grid @2xl:grid-cols-3 @2xl:overflow-visible">
        {cards.map((card, index) => (
          <li
            key={card.id}
            className="w-[78%] shrink-0 snap-start animate-fade-up motion-reduce:animate-none sm:w-72 @2xl:w-auto"
            style={staggerStyle(index)}
          >
            <DiscoverCardLink card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function DiscoverCardLink({ card }: { card: DiscoverCard }) {
  return (
    <Link
      href={card.href}
      className="flex h-full min-h-36 flex-col justify-between gap-4 rounded-2xl border border-line bg-white/[0.03] p-4 transition duration-300
        hover:-translate-y-0.5 hover:border-lime/30 hover:bg-white/[0.05] motion-reduce:transition-none motion-reduce:hover:translate-y-0
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
    >
      <div>
        <Chip tone={card.badge.tone} pulse={card.badge.pulse}>
          {card.badge.label}
        </Chip>
        <h3 className="mt-3 line-clamp-2 font-bold">{card.title}</h3>
        <p className="mt-0.5 truncate text-xs text-muted">{card.subtitle}</p>
      </div>
      <p className="flex items-center justify-between text-sm">
        <span className="text-text/80">{card.detail}</span>
        <span aria-hidden className="text-muted">
          ›
        </span>
      </p>
    </Link>
  );
}
