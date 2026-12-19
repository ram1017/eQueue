"use server";

import { IdSchema } from "@equeue/contracts";
import { redirect } from "next/navigation";
import { createEvent, updateDraft } from "@/lib/api";
import { ApiRequestError } from "@/lib/api/errors";
import { parseCreateEventForm, readCreateEventValues, type CreateEventFormState } from "./create-event-form";

/**
 * Creates the event, or finishes the draft named by the hidden `eventId`.
 * Then: a draft goes back to Hosted; a real event opens its "created" screen (code, share, manage).
 */
export async function createEventAction(_previous: CreateEventFormState, formData: FormData): Promise<CreateEventFormState> {
  const values = readCreateEventValues(formData);
  const result = parseCreateEventForm(values, Date.now());
  if (!result.ok) return { values, errors: result.errors };

  const eventId = formData.get("eventId");
  if (eventId !== null && !IdSchema.safeParse(eventId).success) throw new Error("Invalid event id");

  let destination: string;
  try {
    const event = typeof eventId === "string" ? await updateDraft(eventId, result.request) : await createEvent(result.request);
    destination = event.status === "draft" ? "/activity?view=hosted" : `/events/${event.id}/done`;
  } catch (error) {
    // The API's own message for a rule it enforces (start time passed, no longer a draft); a generic one otherwise.
    const formError =
      error instanceof ApiRequestError && error.status > 0 && error.status < 500
        ? error.message
        : "Could not save the event. Check your connection and try again.";
    return { values, errors: {}, formError };
  }
  redirect(destination);
}
