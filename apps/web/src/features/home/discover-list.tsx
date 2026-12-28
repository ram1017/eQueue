"use client";

import type { DiscoverEvent } from "@equeue/contracts";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { discoverNear } from "@/lib/api/browser";
import { staggerStyle } from "@/lib/ui/stagger";
import { discoverToCard, type DiscoverCard } from "./view-models";

type NearState = "idle" | "locating" | "on" | "denied" | "failed";

const NEAR_MESSAGE: Partial<Record<NearState, string>> = {
  denied: "Location is off for this site. Allow it in the browser to see events near you.",
  failed: "Could not load events near you. Try again.",
};

/**
 * The suggestions row, and "Show events near me". The location is asked for only on that tap, rounded to about 1 km,
 * sent once and never kept.
 */
export function DiscoverList({ initial, nowMs }: { initial: DiscoverEvent[]; nowMs: number }) {
  const [events, setEvents] = useState(initial);
  const [near, setNear] = useState<NearState>("idle");
  const cards = events.map((event) => discoverToCard(event, nowMs));

  function showNearMe() {
    if (!("geolocation" in navigator)) {
      setNear("denied");
      return;
    }
    setNear("locating");
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          setEvents(await discoverNear(coords.latitude, coords.longitude));
          setNear("on");
        } catch {
          setNear("failed");
        }
      },
      (error) => setNear(error.code === error.PERMISSION_DENIED ? "denied" : "failed"),
      { maximumAge: 10 * 60 * 1000, timeout: 15_000 },
    );
  }

  return (
    <section aria-labelledby="discover-title" className="@container">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="discover-title" className="font-display text-xl font-semibold tracking-tight">
            A queue you don&apos;t want to miss
          </h2>
          <p className="mt-1 text-sm text-muted">{near === "on" ? "Near you, trending and opening soon." : "Trending and opening soon."}</p>
        </div>
        {near !== "on" && (
          <Button type="button" variant="ghost" onClick={showNearMe} loading={near === "locating"}>
            Show events near me
          </Button>
        )}
      </div>
      {NEAR_MESSAGE[near] && (
        <p role="status" className="mt-3 text-sm text-alert">
          {NEAR_MESSAGE[near]}
        </p>
      )}

      {cards.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-line bg-white/[0.03] p-4 text-sm text-muted">
          {near === "on" ? "Nothing near you or trending right now." : "Nothing trending right now. Check back soon."}
        </p>
      ) : (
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
      )}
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
