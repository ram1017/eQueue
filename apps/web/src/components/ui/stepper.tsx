"use client";

import { Icon } from "./icons";

export type StepperProps = {
  id: string;
  name: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Read out with the − and + buttons, e.g. "minutes per person". */
  unit: string;
  invalid?: boolean;
  describedBy?: string;
  /** Greyed out and not sent with the form. */
  disabled?: boolean;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** − number +, for small whole numbers. The number can also be typed; it is kept inside min and max. */
export function Stepper({ id, name, value, min, max, onChange, unit, invalid, describedBy, disabled }: StepperProps) {
  const button =
    "flex size-11 shrink-0 items-center justify-center rounded-xl text-text transition hover:bg-white/[0.06] disabled:opacity-30 disabled:hover:bg-transparent motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-lime";
  return (
    <div
      className={`flex min-h-14 items-center justify-between gap-2 rounded-2xl border bg-black/40 px-1.5 transition
        focus-within:border-lime focus-within:ring-4 focus-within:ring-lime/15 motion-reduce:transition-none
        ${invalid ? "border-alert/70" : "border-line"} ${disabled ? "opacity-40" : ""}`}
    >
      <button type="button" aria-label={`Fewer ${unit}`} disabled={disabled || value <= min} onClick={() => onChange(clamp(value - 1, min, max))} className={button}>
        <span aria-hidden className="h-0.5 w-3.5 rounded-full bg-current" />
      </button>
      <input
        id={id}
        name={name}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={Number.isNaN(value) ? "" : value}
        onChange={(e) => onChange(e.target.value === "" ? Number.NaN : Number(e.target.value))}
        onBlur={() => onChange(clamp(Number.isNaN(value) ? min : Math.round(value), min, max))}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="w-full min-w-0 [appearance:textfield] bg-transparent text-center font-display text-xl font-semibold outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button type="button" aria-label={`More ${unit}`} disabled={disabled || value >= max} onClick={() => onChange(clamp(value + 1, min, max))} className={button}>
        <Icon name="plus" className="size-4" />
      </button>
    </div>
  );
}
