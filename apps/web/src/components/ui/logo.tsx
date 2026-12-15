import type { WithClassName } from "@/types";

export type LogoProps = WithClassName & { size?: "sm" | "md" };

const boxSize = { sm: "size-9 rounded-xl text-lg", md: "size-11 rounded-2xl text-xl" } as const;

/** The Q mark with the eQueue wordmark. */
export function Logo({ size = "md", className = "" }: LogoProps) {
  return (
    <span className={`flex items-center gap-3 ${className}`}>
      <span
        className={`flex items-center justify-center bg-lime font-display font-bold text-ink shadow-[0_0_30px] shadow-lime/40 ${boxSize[size]}`}
      >
        Q
      </span>
      <span className="font-display text-lg font-semibold tracking-tight">eQueue</span>
    </span>
  );
}
