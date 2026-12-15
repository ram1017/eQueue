"use client";

import { useSyncExternalStore } from "react";
import { getGreeting } from "@/lib/format/greeting";
import { firstName } from "@/lib/format/person";

const subscribeNever = () => () => {};

/**
 * "Good evening / Hi, Alex". The time of day is the viewer's own, so it is read in the browser;
 * the server (and the first paint) says a neutral "Hello" so the two never disagree.
 */
export function GreetingText({ name }: { name: string }) {
  const greeting = useSyncExternalStore(
    subscribeNever,
    () => getGreeting(new Date().getHours()),
    () => "Hello",
  );

  return (
    <div className="animate-fade-up motion-reduce:animate-none">
      <p className="text-sm font-medium text-muted">{greeting}</p>
      <h1 className="mt-0.5 font-display text-3xl font-semibold tracking-tight sm:text-4xl xl:text-5xl">
        Hi, <span className="bg-gradient-to-r from-lime to-mint bg-clip-text text-transparent">{firstName(name)}</span>
      </h1>
    </div>
  );
}
