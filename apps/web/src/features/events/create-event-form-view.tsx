"use client";

import { EVENT_LIMITS } from "@equeue/contracts";
import { queueUnit } from "@equeue/domain";
import type { LatLngTuple } from "leaflet";
import { type FormEvent, useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Stepper } from "@/components/ui/stepper";
import { Switch } from "@/components/ui/switch";
import { createEventAction } from "./actions";
import { useRevealFirstError } from "@/lib/hooks/use-reveal-first-error";
import { groupSizeHint, NEW_EVENT_VALUES, parseCreateEventForm, readCreateEventValues, type CreateEventFormState, type CreateEventValues } from "./create-event-form";
import { PlacePicker } from "./place-picker";

const field =
  "min-h-14 w-full rounded-2xl border bg-black/40 px-4 text-text outline-none transition [color-scheme:dark] placeholder:text-muted/50 focus:border-lime focus:ring-4 focus:ring-lime/15 motion-reduce:transition-none";
const label = "mb-2 block text-sm font-medium text-muted";
const border = (error?: string) => (error ? "border-alert/70" : "border-line");

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-2 text-sm text-alert">
      {message}
    </p>
  );
}

const toPosition = (lat: string, lng: string): LatLngTuple | null =>
  lat && lng && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) ? [Number(lat), Number(lng)] : null;

export type CreateEventFormProps = {
  /** Earliest date to offer, yyyy-mm-dd in the event's zone. */
  today: string;
  /** Set when finishing a draft: the form starts from it and saves over it. */
  draft?: { id: string; values: CreateEventValues };
};

/**
 * Create event: name, when it starts, when the queue opens (now or a planned time), where (pin optional),
 * group size, optional pace, details. Create, or save as draft.
 */
export function CreateEventForm({ today, draft }: CreateEventFormProps) {
  const [state, action, pending] = useActionState(createEventAction, {
    values: draft?.values ?? NEW_EVENT_VALUES,
    errors: {},
  });
  const { values } = state;
  // Problems found in the browser before sending: the form is not sent, so no spinner promises a save.
  const [localErrors, setLocalErrors] = useState<CreateEventFormState["errors"] | null>(null);
  const errors = localErrors ?? state.errors;
  const [intent, setIntent] = useState<"publish" | "draft">("publish");
  const [estimateWait, setEstimateWait] = useState(values.estimateWait === "on");
  const [queueNow, setQueueNow] = useState(values.queueNow === "on");
  const [minPerPerson, setMinPerPerson] = useState(Number(values.minPerPerson));
  const [maxPartySize, setMaxPartySize] = useState(Number(values.maxPartySize));
  const servedAs = queueUnit(maxPartySize, 1);
  const [description, setDescription] = useState(values.description);
  const formRef = useRef<HTMLFormElement>(null);
  useRevealFirstError(formRef, localErrors ?? state);

  /** Runs the same checks as the server action first; only a form that passes is sent. */
  function checkBeforeSending(e: FormEvent<HTMLFormElement>) {
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const result = parseCreateEventForm(readCreateEventValues(new FormData(e.currentTarget, submitter)), Date.now());
    if (result.ok) {
      setLocalErrors(null);
      return;
    }
    e.preventDefault();
    setLocalErrors(result.errors);
  }

  return (
    <form ref={formRef} action={action} onSubmit={checkBeforeSending} noValidate className="space-y-6">
      {draft && <input type="hidden" name="eventId" value={draft.id} />}
      <div>
        <label htmlFor="name" className={label}>
          Event name
        </label>
        <input
          id="name"
          name="name"
          defaultValue={values.name}
          maxLength={EVENT_LIMITS.nameMax}
          placeholder="Evening Aarti"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? "name-error" : undefined}
          className={`${field} ${border(errors.name)}`}
        />
        <FieldError id="name-error" message={errors.name} />
      </div>

      <fieldset>
        <legend className={label}>Event starts</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="sr-only" htmlFor="date">
            Date
          </label>
          <input
            id="date"
            name="date"
            type="date"
            min={today}
            defaultValue={values.date}
            aria-invalid={errors.date ? true : undefined}
            aria-describedby={errors.date ? "date-error" : undefined}
            className={`${field} ${border(errors.date)}`}
          />
          <label className="sr-only" htmlFor="time">
            Time
          </label>
          <input
            id="time"
            name="time"
            type="time"
            defaultValue={values.time}
            aria-invalid={errors.date ? true : undefined}
            aria-describedby={errors.date ? "date-error" : undefined}
            className={`${field} ${border(errors.date)}`}
          />
        </div>
        <FieldError id="date-error" message={errors.date} />
      </fieldset>

      {/* Queue opening: now, or a planned time. Planned queues still wait for the host to press "Open queue". */}
      <fieldset aria-labelledby="queueNow-label">
        <div className="mb-2 flex min-h-8 items-center gap-3">
          <Switch id="queueNow" name="queueNow" checked={queueNow} onChange={setQueueNow} labelledBy="queueNow-label" />
          <span id="queueNow-label" className="text-sm font-medium text-muted">
            {queueNow ? "Open the queue now" : "Open the queue at"}
          </span>
        </div>
        <div className={`grid grid-cols-2 gap-3 ${queueNow ? "opacity-40" : ""}`}>
          <label className="sr-only" htmlFor="queueDate">
            Queue opening date
          </label>
          <input
            id="queueDate"
            name="queueDate"
            type="date"
            min={today}
            disabled={queueNow}
            defaultValue={values.queueDate}
            aria-invalid={errors.queueOpensAt ? true : undefined}
            aria-describedby={errors.queueOpensAt ? "queueOpensAt-error" : undefined}
            className={`${field} ${border(errors.queueOpensAt)} disabled:cursor-not-allowed`}
          />
          <label className="sr-only" htmlFor="queueTime">
            Queue opening time
          </label>
          <input
            id="queueTime"
            name="queueTime"
            type="time"
            disabled={queueNow}
            defaultValue={values.queueTime}
            aria-invalid={errors.queueOpensAt ? true : undefined}
            aria-describedby={errors.queueOpensAt ? "queueOpensAt-error" : undefined}
            className={`${field} ${border(errors.queueOpensAt)} disabled:cursor-not-allowed`}
          />
        </div>
        <FieldError id="queueOpensAt-error" message={errors.queueOpensAt} />
      </fieldset>

      <PlacePicker
        defaultPlace={values.place}
        defaultPosition={toPosition(values.lat, values.lng)}
        placeError={errors.place}
        locationError={errors.location}
      />

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          {/* Optional: not every queue moves at a steady pace. Off = the stepper is disabled and nothing is sent. */}
          <div className="mb-2 flex min-h-8 items-center gap-3">
            <Switch
              id="estimateWait"
              name="estimateWait"
              checked={estimateWait}
              onChange={setEstimateWait}
              labelledBy="minPerPerson-label"
            />
            <label id="minPerPerson-label" htmlFor="minPerPerson" className="text-sm font-medium text-muted">
              Minutes per {servedAs}
            </label>
          </div>
          <Stepper
            id="minPerPerson"
            name="minPerPerson"
            value={minPerPerson}
            onChange={setMinPerPerson}
            min={EVENT_LIMITS.minPerPerson.min}
            max={EVENT_LIMITS.minPerPerson.max}
            unit={`minutes per ${servedAs}`}
            disabled={!estimateWait}
            invalid={Boolean(errors.minPerPerson)}
            describedBy={errors.minPerPerson ? "minPerPerson-error" : undefined}
          />
          <FieldError id="minPerPerson-error" message={errors.minPerPerson} />
        </div>
        <div>
          <label htmlFor="maxPartySize" className="mb-2 flex min-h-8 items-center text-sm font-medium text-muted">
            Max people per booking
          </label>
          <Stepper
            id="maxPartySize"
            name="maxPartySize"
            value={maxPartySize}
            onChange={setMaxPartySize}
            min={EVENT_LIMITS.maxPartySize.min}
            max={EVENT_LIMITS.maxPartySize.max}
            unit="people per booking"
            invalid={Boolean(errors.maxPartySize)}
            describedBy={errors.maxPartySize ? "maxPartySize-error" : "maxPartySize-hint"}
          />
          {!errors.maxPartySize && (
            <p id="maxPartySize-hint" className="mt-2 text-xs text-muted">
              {groupSizeHint(maxPartySize)}
            </p>
          )}
          <FieldError id="maxPartySize-error" message={errors.maxPartySize} />
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <label htmlFor="description" className="text-sm font-medium text-muted">
            Description <span className="text-muted/60">(optional)</span>
          </label>
          <span className="font-mono text-xs text-muted/70">
            {description.length}/{EVENT_LIMITS.descriptionMax}
          </span>
        </div>
        <textarea
          id="description"
          name="description"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={EVENT_LIMITS.descriptionMax}
          placeholder="What should visitors know? Entry gate, what to bring, parking…"
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? "description-error" : undefined}
          className={`${field} min-h-28 resize-y py-3 ${border(errors.description)}`}
        />
        <FieldError id="description-error" message={errors.description} />
      </div>

      {state.formError && (
        <p role="alert" className="rounded-2xl border border-alert/30 bg-alert/10 px-4 py-3 text-sm text-alert">
          {state.formError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:justify-end">
        <Button
          type="submit"
          name="intent"
          value="draft"
          variant="ghost"
          onClick={() => setIntent("draft")}
          loading={pending && intent === "draft"}
          disabled={pending}
        >
          {draft ? "Save draft" : "Save as draft"}
        </Button>
        <Button
          type="submit"
          name="intent"
          value="publish"
          onClick={() => setIntent("publish")}
          loading={pending && intent === "publish"}
          disabled={pending}
        >
          Create event
        </Button>
      </div>
    </form>
  );
}
