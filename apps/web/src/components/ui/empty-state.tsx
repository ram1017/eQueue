import type { ReactNode } from "react";
import type { IconName, WithClassName } from "@/types";
import { Icon } from "./icons";

export type EmptyStateProps = WithClassName & {
  icon: IconName;
  title: string;
  description?: string;
  /** A Button or ButtonLink. */
  action?: ReactNode;
};

/** Used for empty lists and for errors: same shape, different icon and action. */
export function EmptyState({ icon, title, description, action, className = "" }: EmptyStateProps) {
  return (
    <div
      className={`flex animate-fade-up flex-col items-center rounded-3xl border border-dashed border-line bg-white/[0.02] px-6 py-12 text-center motion-reduce:animate-none ${className}`}
    >
      <span className="flex size-14 items-center justify-center rounded-2xl bg-lime/10 text-lime shadow-[0_0_40px_-8px] shadow-lime/40">
        <Icon name={icon} />
      </span>
      <h3 className="mt-4 font-display text-xl font-semibold tracking-tight">{title}</h3>
      {description && <p className="mt-1 max-w-xs text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
