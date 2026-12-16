/**
 * Decorative: a line of dots gliding towards a thin lime ring. Moves with your scroll (it reaches the ring as the
 * page ends) where the browser supports scroll timelines; elsewhere it steps forward every few seconds.
 * The dots are a repeating mask over a grey-to-lime gradient, so each one warms to lime as it nears the ring,
 * and the outer mask dissolves it there; the ring pings in step (same 2.4s as `queue-flow`).
 * Still for reduced motion, hidden from screen readers.
 */
export function QueueStrip() {
  return (
    <div aria-hidden className="flex h-10 items-center gap-2">
      <span className="relative flex size-4 shrink-0 items-center justify-center">
        <span className="queue-ring-motion absolute inset-0 rounded-full border border-lime" />
        <span className="size-4 rounded-full border border-lime/70" />
        <span className="absolute size-1.5 rounded-full bg-lime" />
      </span>
      <div className="min-w-0 flex-1 [mask-image:linear-gradient(to_right,transparent,black_8%,black_70%,transparent)]">
        <div
          className="queue-strip-motion h-3 bg-[linear-gradient(to_right,var(--color-lime),rgb(255_255_255/0.22)_28%)]
            [mask-image:radial-gradient(circle,black_2.5px,transparent_3px)] [mask-repeat:repeat-x] [mask-size:2rem_100%]"
        />
      </div>
    </div>
  );
}
