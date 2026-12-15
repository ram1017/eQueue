import type { ComponentPropsWithoutRef } from "react";
import type { Tone } from "@/types";

const tones: Record<Tone, string> = {
  neutral: "border-lime/20 bg-lime/10 text-lime-soft",
  lime: "border-transparent bg-gradient-to-br from-lime to-mint text-ink",
  ok: "border-mint/25 bg-mint/10 text-open",
  alert: "border-alert/25 bg-alert/10 text-alert",
};

export type ChipProps = ComponentPropsWithoutRef<"span"> & {
  tone?: Tone;
  /** Pulsing dot for live status. */
  pulse?: boolean;
};

export function Chip({ tone = "neutral", pulse, className = "", children, ...rest }: ChipProps) {
  return (
    <span
      {...rest}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.7rem] font-extrabold tracking-wide ${tones[tone]} ${className}`}
    >
      {pulse && <span aria-hidden className="size-1.5 animate-live rounded-full bg-current motion-reduce:animate-none" />}
      {children}
    </span>
  );
}
