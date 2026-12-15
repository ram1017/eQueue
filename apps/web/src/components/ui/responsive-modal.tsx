"use client";

import { useEffect, useId, useRef } from "react";
import type { WithChildren } from "@/types";

export type ResponsiveModalProps = WithChildren & {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
};

/**
 * One dialog, two layouts: a bottom sheet on phones, a centred dialog from `md`.
 * Built on the native <dialog>, so the browser traps focus, makes the page behind inert and closes on Escape.
 */
export function ResponsiveModal({ open, onClose, title, description, children }: ResponsiveModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) return;
    // A modal dialog does not stop the page behind from scrolling.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Fires for Escape and for dialog.close(); both mean "closed".
      onClose={onClose}
      // A click on the backdrop lands on the <dialog> itself, not on its content.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto h-fit w-[calc(100%-2rem)] max-w-md rounded-3xl border border-line bg-forest p-0 text-text shadow-2xl shadow-black/60
        backdrop:bg-black/60 backdrop:backdrop-blur-sm
        max-md:mb-0 max-md:w-full max-md:max-w-none max-md:rounded-b-none
        open:max-md:animate-sheet-up open:md:animate-fade-up motion-reduce:animate-none motion-reduce:open:animate-none"
    >
      <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <span aria-hidden className="mx-auto mb-5 block h-1 w-10 rounded-full bg-line md:hidden" />
        <h2 id={titleId} className="font-display text-2xl font-semibold tracking-tight">
          {title}
        </h2>
        {description && (
          <p id={descriptionId} className="mt-2 text-muted">
            {description}
          </p>
        )}
        <div className="mt-6">{children}</div>
      </div>
    </dialog>
  );
}
