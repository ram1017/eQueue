import { SectionLabel } from "@/components/ui/section-label";
import { staggerStyle } from "@/lib/ui/stagger";
import { buildLane } from "./queue-math";

/** The line in front of you: first 10 people as boxes, then "+N more", then your own box. */
export function QueueLane({ ahead }: { ahead: number }) {
  const { boxes, hidden, youPosition } = buildLane(ahead);
  const box =
    "grid h-10 min-w-9 animate-fade-up place-items-center rounded-xl border text-sm font-bold motion-reduce:animate-none";

  return (
    <section>
      <SectionLabel>In front of you</SectionLabel>
      <ol
        aria-label={`You are number ${youPosition} in line`}
        className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-panel/70 p-4"
      >
        {Array.from({ length: boxes }, (_, index) => (
          <li
            key={index}
            style={staggerStyle(index, 40)}
            className={`${box} ${
              index === 0
                ? "border-transparent bg-gradient-to-br from-lime to-mint text-ink shadow-[0_0_16px] shadow-lime/40"
                : "border-lime/30 bg-white/[0.03] text-text"
            }`}
          >
            {index + 1}
          </li>
        ))}
        {hidden > 0 && (
          <li className="px-2 text-center text-[0.7rem] leading-tight text-muted">
            <span aria-hidden className="block text-2xl tracking-widest text-lime">
              ···
            </span>
            +{hidden} more
          </li>
        )}
        <li
          style={staggerStyle(boxes, 40)}
          className="animate-fade-up rounded-xl bg-text px-3 py-1 text-center text-sm leading-tight font-bold text-ink shadow-[0_0_0_3px] shadow-lime/50 motion-reduce:animate-none"
        >
          You
          <span className="block text-[0.65rem] font-semibold">#{youPosition}</span>
        </li>
      </ol>
      <p className="mt-3 text-xs text-muted">Each box is one person. The lime one is at the front; as people are served, everyone moves up.</p>
    </section>
  );
}
