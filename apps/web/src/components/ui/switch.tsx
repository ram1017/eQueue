"use client";

export type SwitchProps = {
  id: string;
  /** Sent with the form as "on" while checked, nothing while off, like a checkbox. */
  name?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Id of the visible label. */
  labelledBy: string;
  describedBy?: string;
};

/** On/off toggle. A 44px hit area around a small track. */
export function Switch({ id, name, checked, onChange, labelledBy, describedBy }: SwitchProps) {
  return (
    <>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        onClick={() => onChange(!checked)}
        className="group -m-1.5 flex min-h-11 min-w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
      >
        <span
          aria-hidden
          className={`relative h-7 w-12 rounded-full ring-1 transition-colors duration-200 motion-reduce:transition-none
            ${checked ? "bg-lime ring-lime" : "bg-white/10 ring-line"}`}
        >
          <span
            className={`absolute top-1 left-1 size-5 rounded-full shadow transition-transform duration-200 motion-reduce:transition-none
              ${checked ? "translate-x-5 bg-ink" : "bg-text/80"}`}
          />
        </span>
      </button>
      {name && checked && <input type="hidden" name={name} value="on" />}
    </>
  );
}
