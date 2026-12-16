"use server";

import { IdSchema } from "@equeue/contracts";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { JoinRefused, joinQueue, setEventNotify } from "@/lib/api";

export type EventActionResult = { error: string | null };

/** Join an open or live queue, then open the tracker. A refused join comes back as words the visitor can act on. */
export async function joinQueueAction(eventId: string, partySize: number): Promise<EventActionResult> {
  if (!IdSchema.safeParse(eventId).success || !Number.isInteger(partySize)) throw new Error("Invalid request");
  let bookingId: string;
  try {
    bookingId = (await joinQueue(eventId, { partySize })).id;
  } catch (error) {
    if (error instanceof JoinRefused) return { error: error.message };
    return { error: "Could not join. Check your connection and try again." };
  }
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
