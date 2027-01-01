"use server";

import { type AdmitPersonRequest, AdmitPersonRequestSchema, IdSchema } from "@equeue/contracts";
import { revalidatePath } from "next/cache";
import {
  admitPerson,
  closeEvent,
  HostActionError,
  markNoShow,
  openEventQueue,
  pauseEvent,
  removeFromQueue,
  resumeEvent,
  serveNext,
  startEvent,
} from "@/lib/api";
import type { HostAction } from "./view-model";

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

const STEP: Record<HostAction, (eventId: string) => Promise<unknown>> = {
  openQueue: openEventQueue,
  start: startEvent,
  serveNext,
  resume: resumeEvent,
  noShow: markNoShow,
  pause: pauseEvent,
  close: closeEvent,
};

/** One host step: Open queue, Start event, Next, Resume, No-show, Pause or Close event. */
export async function hostStepAction(eventId: string, kind: HostAction): Promise<HostActionResult> {
  if (!Object.hasOwn(STEP, kind)) throw new Error("Unknown action");
  return run(eventId, () => STEP[kind](eventId));
}

/** Take one party out of the queue. */
export async function removePartyAction(eventId: string, bookingId: string): Promise<HostActionResult> {
  checkId(bookingId);
  return run(eventId, () => removeFromQueue(eventId, bookingId));
}

/** Tick (or untick) one person of the party being served. */
export async function admitPersonAction(eventId: string, bookingId: string, request: AdmitPersonRequest): Promise<HostActionResult> {
  checkId(bookingId);
  if (!AdmitPersonRequestSchema.safeParse(request).success) throw new Error("Invalid person");
  return run(eventId, () => admitPerson(eventId, bookingId, request));
}
