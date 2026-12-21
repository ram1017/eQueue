"use server";

import { IdSchema } from "@equeue/contracts";
import { isEventCode, normalizeEventCode } from "@equeue/domain";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { JoinRefused, joinQueue, setEventNotify } from "@/lib/api";

export type EventActionResult = { error: string | null };

/**
 * Join the queue, then open the tracker. A refused join comes back as words the visitor can act on; someone already
 * in this queue goes to their tracker instead.
 */
export async function joinQueueAction(code: string, partySize: number): Promise<EventActionResult> {
  const eventCode = normalizeEventCode(code);
  if (!isEventCode(eventCode) || !Number.isInteger(partySize)) throw new Error("Invalid request");
  let bookingId: string;
  try {
    bookingId = (await joinQueue(eventCode, { partySize })).id;
  } catch (error) {
    if (error instanceof JoinRefused && error.bookingId) bookingId = error.bookingId;
    else if (error instanceof JoinRefused) return { error: error.message };
    else return { error: "Could not join. Check your connection and try again." };
  }
  revalidatePath("/");
  revalidatePath("/activity");
  redirect(`/queue/${bookingId}`);
}

/** "Notify me when the queue opens", on or off. */
export async function setNotifyAction(eventId: string, code: string, on: boolean): Promise<EventActionResult> {
  if (!IdSchema.safeParse(eventId).success) throw new Error("Invalid request");
  try {
    await setEventNotify(eventId, on);
  } catch {
    return { error: "Could not save that. Try again." };
  } finally {
    revalidatePath(`/e/${code}`);
    revalidatePath("/activity");
  }
  return { error: null };
}
