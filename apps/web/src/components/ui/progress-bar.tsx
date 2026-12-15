import type { WithClassName } from "@/types";

export type ProgressBarProps = WithClassName & {
  /** 0-100 */
  value: number;
  /** Accessible name, e.g. "Queue progress". */
  label: string;
};

/** Thin glowing bar that grows in from the left. */
export function ProgressBar({ value, label, className = "" }: ProgressBarProps) {
  const percent = Math.min(100, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={`h-2 overflow-hidden rounded-full bg-white/10 ${className}`}
    >
      <div
        className="h-full min-w-2 origin-left animate-grow rounded-full bg-gradient-to-r from-mint to-lime shadow-[0_0_18px] shadow-lime/50 motion-reduce:animate-none"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
