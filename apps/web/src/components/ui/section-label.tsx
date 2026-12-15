import type { WithChildren, WithClassName } from "@/types";

/** Small mono caps label that titles a group of cards. */
export function SectionLabel({ children, className = "" }: WithChildren & WithClassName) {
  return (
    <h2 className={`font-mono text-[0.7rem] tracking-[0.17em] text-lime/70 uppercase ${className}`}>{children}</h2>
  );
}
