import type { ButtonHTMLAttributes } from "react";

type Variant = "lime" | "ink" | "ghost";

const variants: Record<Variant, string> = {
  lime: "bg-lime text-ink shadow-[0_8px_30px_-8px] shadow-lime/50 hover:bg-lime-soft hover:shadow-lime/70",
  ink: "bg-ink text-lime ring-1 ring-line hover:ring-lime/40",
  ghost: "bg-transparent text-text ring-1 ring-line hover:bg-surface hover:ring-lime/30",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  wide?: boolean;
  loading?: boolean;
};

export function Button({ variant = "lime", wide, loading, disabled, className = "", children, ...rest }: Props) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`relative inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold
        transition duration-200 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime
        disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:active:scale-100
        ${wide ? "w-full" : ""} ${variants[variant]} ${className}`}
    >
      {loading && (
        <span
          aria-hidden
          className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
        />
      )}
      {children}
    </button>
  );
}
