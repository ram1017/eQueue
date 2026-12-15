import { EVENT_CODE_PATTERN } from "@equeue/domain";
import { z } from "zod";

/** Primary key of every record (Postgres uuid). */
export const IdSchema = z.uuid();
export type Id = z.infer<typeof IdSchema>;

/** ISO 8601 timestamp with an offset, e.g. 2026-12-14T17:00:00+05:30. */
export const IsoDateTimeSchema = z.iso.datetime({ offset: true });
export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;

/** The short code a host shares: 6 uppercase letters or digits. */
export const EventCodeSchema = z.string().regex(EVENT_CODE_PATTERN, "Event code is 6 letters or digits");
export type EventCode = z.infer<typeof EventCodeSchema>;

/** A count that cannot be negative, e.g. people in a queue. */
export const CountSchema = z.number().int().nonnegative();
