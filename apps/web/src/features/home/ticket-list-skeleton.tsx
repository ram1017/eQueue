import { Skeleton } from "@/components/ui/skeleton";
import type { WithClassName } from "@/types";

export type TicketListSkeletonProps = WithClassName & { count?: number };

/** Loading state with the same grid as `TicketList`, so nothing jumps when data arrives. */
export function TicketListSkeleton({ count = 3, className = "" }: TicketListSkeletonProps) {
  return (
    <ul aria-hidden className={`grid gap-3 @2xl:grid-cols-2 ${className}`}>
      {Array.from({ length: count }, (_, index) => (
        <li key={index}>
          <Skeleton className="h-24 rounded-2xl" />
        </li>
      ))}
    </ul>
  );
}
