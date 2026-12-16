"use server";

import { redirect } from "next/navigation";
import { createEvent } from "@/lib/api";
import { parseCreateEventForm, readCreateEventValues, type CreateEventFormState } from "./create-event-form";

/** Checks the form, creates the event, then opens its "created" screen (or Hosted, for a draft). */
export async function createEventAction(_previous: CreateEventFormState, formData: FormData): Promise<CreateEventFormState> {
  const values = readCreateEventValues(formData);
  const result = parseCreateEventForm(values, Date.now());
  if (!result.ok) return { values, errors: result.errors };

  let destination: string;
  try {
    const event = await createEvent(result.request);
    destination = event.status === "draft" ? "/activity?view=hosted" : `/events/${event.id}/done`;
  } catch {
    return { values, errors: {}, formError: "Could not save the event. Check your connection and try again." };
  }
  redirect(destination);
}
