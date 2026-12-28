"use server";

import { IdSchema, UpdateNotifyEmailRequestSchema } from "@equeue/contracts";
import { isEventCode, normalizeEventCode } from "@equeue/domain";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { JoinRefused, joinQueue, NotifyEmailRequired, setEventNotify, setNotifyEmail } from "@/lib/api";

export type EventActionResult = { error: string | null };

/** `needsEmail`: Notify me was refused because there is no email to send the alert to; ask for one. */
export type NotifyActionResult = EventActionResult & { needsEmail?: boolean };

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
export async function setNotifyAction(eventId: string, code: string, on: boolean): Promise<NotifyActionResult> {
  if (!IdSchema.safeParse(eventId).success) throw new Error("Invalid request");
  try {
    await setEventNotify(eventId, on);
  } catch (error) {
    if (error instanceof NotifyEmailRequired) return { error: null, needsEmail: true };
    return { error: "Could not save that. Try again." };
  } finally {
    revalidatePath(`/e/${code}`);
    revalidatePath("/activity");
  }
  return { error: null };
}

/** Saves the email alerts go to (kept for later ones too), then turns Notify me on. */
export async function notifyByEmailAction(eventId: string, code: string, email: string): Promise<NotifyActionResult> {
  if (!IdSchema.safeParse(eventId).success) throw new Error("Invalid request");
  const parsed = UpdateNotifyEmailRequestSchema.safeParse({ email: email.trim() });
  if (!parsed.success) return { error: "Enter a valid email address." };
  try {
    await setNotifyEmail(parsed.data);
  } catch {
    return { error: "Could not save that email. Try again." };
  }
  revalidatePath("/me");
  return setNotifyAction(eventId, code, true);
}
