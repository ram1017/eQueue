import type { ReactNode } from "react";

/** Props mixins. Combine with `&`, narrow with Pick/Omit, never redeclare. */
export type WithClassName = { className?: string };
export type WithChildren = { children: ReactNode };

/** Colour intent shared by chips, ticket badges and the view-models that pick them. */
export type Tone = "neutral" | "lime" | "ok" | "alert";

/** Items sharing one calendar day, in the order they were given. */
export type DayGroup<T> = {
  /** yyyy-mm-dd in the app time zone. */
  key: string;
  /** "Today", "Tomorrow" or "Sat 14 Dec". */
  label: string;
  items: T[];
};
