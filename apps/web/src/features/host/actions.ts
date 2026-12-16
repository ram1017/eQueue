"use server";

import { IdSchema } from "@equeue/contracts";
import { revalidatePath } from "next/cache";
import { HostActionError, openEventQueue, removeFromQueue, serveNext, startEvent } from "@/lib/api";
import type { HostPrimaryAction } from "./view-model";

export type HostActionResult = { error: string | null };

function checkId(value: string): void {
  if (!IdSchema.safeParse(value).success) throw new Error("Invalid id");
}

/** Runs one host step, then refreshes the host page and the Hosted list. A refused step comes back as a message. */
async function run(eventId: string, step: () => Promise<unknown>): Promise<HostActionResult> {
  checkId(eventId);
  try {
    await step();
  } catch (error) {
    if (error instanceof HostActionError) return { error: `${error.message}. The page has been refreshed.` };
    return { error: "Something went wrong. Check your connection and try again." };
  } finally {
    revalidatePath(`/host/${eventId}`);
    revalidatePath("/activity");
  }
  return { error: null };
}

const STEP: Record<HostPrimaryAction, (eventId: string) => Promise<unknown>> = {
  openQueue: openEventQueue,
  start: startEvent,
  serveNext,
};

/** "Open queue", "Start event" or "Serve next". */
export async function hostStepAction(eventId: string, kind: HostPrimaryAction): Promise<HostActionResult> {
  if (!(kind in STEP)) throw new Error("Unknown action");
  return run(eventId, () => STEP[kind](eventId));
}

/** Take one party out of the queue. */
export async function removePartyAction(eventId: string, bookingId: string): Promise<HostActionResult> {
  checkId(bookingId);
  return run(eventId, () => removeFromQueue(eventId, bookingId));
}
