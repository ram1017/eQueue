import {
  CreateEventRequestSchema,
  EVENT_LIMITS,
  type CreateEventRequest,
} from "@equeue/contracts";
import { zonedIso } from "@/lib/format/time";

/** Inputs of the create-event form, by `name`. */
export const CREATE_EVENT_FIELDS = [
  "name",
  "date",
  "time",
  "place",
  "lat",
  "lng",
  "estimateWait",
  "minPerPerson",
  "maxPartySize",
  "description",
  "intent",
] as const;
export type CreateEventField = (typeof CREATE_EVENT_FIELDS)[number];
export type CreateEventValues = Record<CreateEventField, string>;

/** Where an error shows: under a field, or for the pin (optional, but must be whole), under the map. */
export type CreateEventErrorKey = Exclude<CreateEventField, "lat" | "lng" | "intent" | "time" | "estimateWait"> | "location";

export type CreateEventFormState = {
  /** What was typed, so nothing is lost when the server says no. */
  values: CreateEventValues;
  errors: Partial<Record<CreateEventErrorKey, string>>;
  /** Not tied to one field, e.g. the request failed. */
  formError?: string;
};

export const EMPTY_CREATE_EVENT: CreateEventValues = {
  name: "",
  date: "",
  time: "",
  place: "",
  lat: "",
  lng: "",
  /** "on" when the host wants a time per person; off by default. */
  estimateWait: "",
  minPerPerson: String(EVENT_LIMITS.minPerPerson.default),
  maxPartySize: String(EVENT_LIMITS.maxPartySize.default),
  description: "",
  intent: "publish",
};

/** Text of every submitted field; a missing one keeps its default. */
export function readCreateEventValues(form: { get(name: string): unknown }): CreateEventValues {
  const values = { ...EMPTY_CREATE_EVENT };
  for (const field of CREATE_EVENT_FIELDS) {
    const raw = form.get(field);
    if (typeof raw === "string") values[field] = raw;
  }
  return values;
}

const MESSAGE: Record<Exclude<CreateEventErrorKey, "date">, string> = {
  name: `Give it a name of ${EVENT_LIMITS.nameMin} to ${EVENT_LIMITS.nameMax} characters.`,
  place: `Add where it happens, up to ${EVENT_LIMITS.placeMax} characters.`,
  location: "That pin looks off. Tap the map again, or remove it.",
  minPerPerson: `Between ${EVENT_LIMITS.minPerPerson.min} and ${EVENT_LIMITS.minPerPerson.max} minutes.`,
  maxPartySize: `Between ${EVENT_LIMITS.maxPartySize.min} and ${EVENT_LIMITS.maxPartySize.max} people.`,
  description: `Keep it under ${EVENT_LIMITS.descriptionMax} characters.`,
};

const toNumber = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));
/** An empty pin coordinate means "no pin", which is fine. */
const toOptionalNumber = (value: string) => (value.trim() === "" ? undefined : Number(value));

/**
 * Checks the form against the `POST /events` contract, plus "starts in the future" against `nowMs`.
 * Friendly messages per field; the contract stays the one source of the rules.
 */
export function parseCreateEventForm(
  values: CreateEventValues,
  nowMs: number,
): { ok: true; request: CreateEventRequest } | { ok: false; errors: CreateEventFormState["errors"] } {
  const errors: CreateEventFormState["errors"] = {};
  const startsAt = zonedIso(values.date, values.time);

  if (!startsAt) errors.date = "Pick a date and a time.";
  else if (Date.parse(startsAt) <= nowMs) errors.date = "Pick a time in the future.";

  const parsed = CreateEventRequestSchema.safeParse({
    name: values.name,
    startsAt: startsAt ?? "",
    place: values.place,
    lat: toOptionalNumber(values.lat),
    lng: toOptionalNumber(values.lng),
    minPerPerson: values.estimateWait === "on" ? toNumber(values.minPerPerson) : undefined,
    maxPartySize: toNumber(values.maxPartySize),
    description: values.description.trim() === "" ? undefined : values.description,
    intent: values.intent === "draft" ? "draft" : "publish",
  });

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (field === "lat" || field === "lng") errors.location ??= MESSAGE.location;
      else if (field === "name" || field === "place" || field === "minPerPerson" || field === "maxPartySize" || field === "description")
        errors[field] ??= MESSAGE[field];
    }
  }

  if (!parsed.success || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, request: parsed.data };
}
