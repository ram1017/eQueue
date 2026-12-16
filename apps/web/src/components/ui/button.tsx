import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import type { WithClassName } from "@/types";
import { Icon } from "./icons";

export type ButtonVariant = "lime" | "ink" | "ghost" | "danger";

const variants: Record<ButtonVariant, string> = {
  lime: "bg-lime text-ink shadow-[0_8px_30px_-8px] shadow-lime/50 hover:bg-lime-soft hover:shadow-lime/70",
  ink: "bg-ink text-lime ring-1 ring-line hover:ring-lime/40",
  danger: "bg-alert/15 text-alert ring-1 ring-alert/40 hover:bg-alert/25",
  ghost: "bg-transparent text-text ring-1 ring-line hover:bg-surface hover:ring-lime/30",
};

/** The busy fill inside each look: a shade that reads on that button's colour. */
const fills: Record<ButtonVariant, string> = {
  lime: "bg-ink/15",
  ink: "bg-lime/15",
  danger: "bg-alert/25",
  ghost: "bg-lime/15",
};

export type ButtonStyleProps = { variant?: ButtonVariant; wide?: boolean };

/** One place for button looks, shared by `Button` and `ButtonLink`. */
export function buttonClasses({ variant = "lime", wide }: ButtonStyleProps, className = ""): string {
  return `relative inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold
    transition duration-200 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100
    focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime
    disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:active:scale-100
    aria-busy:cursor-progress aria-busy:opacity-100
    ${wide ? "w-full" : ""} ${variants[variant]} ${className}`;
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  ButtonStyleProps & {
    /** Working: a fill sweeps across and a spinner shows. The button stays full colour, not faded like disabled. */
    loading?: boolean;
    /** Just finished: the fill completes and a check shows. Pair it with past-tense text, e.g. "Queue opened". */
    done?: boolean;
  };

export function Button({ variant = "lime", wide, loading, done, disabled, className = "", children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, wide }, `overflow-hidden ${className}`)}
    >
      {(loading || done) && (
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-0 origin-left ${fills[variant]}
            ${done ? "scale-x-100 transition-transform duration-300" : "animate-progress-fill motion-reduce:scale-x-100 motion-reduce:animate-none"}`}
        />
      )}
      <span className="relative inline-flex items-center justify-center gap-2">
        {loading && (
          <span
            aria-hidden
            className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
          />
        )}
        {done && !loading && <Icon name="check" className="size-5" />}
        {children}
      </span>
    </button>
  );
}

export type ButtonLinkProps = Omit<ComponentProps<typeof Link>, "className"> & ButtonStyleProps & WithClassName;

/** A link that looks like a button. */
export function ButtonLink({ variant, wide, className = "", ...rest }: ButtonLinkProps) {
  return <Link {...rest} className={buttonClasses({ variant, wide }, className)} />;
}
