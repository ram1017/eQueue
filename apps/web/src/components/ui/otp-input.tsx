"use client";

import { useState } from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  invalid?: boolean;
  label: string;
  autoFocus?: boolean;
};

/**
 * One real input (keeps paste, one-time-code autofill and screen readers working)
 * drawn as separate boxes on top.
 */
export function OtpInput({ value, onChange, length = 6, invalid, label, autoFocus }: Props) {
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, length - 1);

  return (
    <div className={`relative ${invalid ? "animate-shake motion-reduce:animate-none" : ""}`}>
      <input
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={length}
        autoFocus={autoFocus}
        className="absolute inset-0 z-10 w-full cursor-text opacity-0"
      />
      <div aria-hidden className="grid grid-cols-6 gap-2 sm:gap-3">
        {Array.from({ length }, (_, i) => {
          const char = value[i];
          const isActive = focused && i === active && value.length < length;
          return (
            <div
              key={i}
              className={`flex aspect-[4/5] items-center justify-center rounded-2xl border bg-forest font-display text-2xl
                transition duration-200 motion-reduce:transition-none sm:text-3xl
                ${invalid ? "border-alert/70 text-alert" : char ? "border-lime/50 text-lime" : "border-line text-text"}
                ${isActive ? "border-lime ring-4 ring-lime/15" : ""}`}
            >
              {char ?? (isActive && <span className="h-7 w-0.5 animate-blink bg-lime motion-reduce:animate-none" />)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
