"use server";

import { IdSchema } from "@equeue/contracts";
import { redirect } from "next/navigation";
import { leaveBooking } from "@/lib/api";

/** Gives up a place in a queue, then returns to the list. */
export async function leaveQueueAction(bookingId: string): Promise<void> {
  if (!IdSchema.safeParse(bookingId).success) throw new Error("Invalid booking id");
  await leaveBooking(bookingId);
  redirect("/scheduled");
}
