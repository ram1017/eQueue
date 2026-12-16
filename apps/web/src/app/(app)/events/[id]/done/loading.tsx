import { Skeleton } from "@/components/ui/skeleton";

export default function EventCreatedLoading() {
  return (
    <div aria-hidden className="mx-auto max-w-md space-y-8 pt-4">
      <Skeleton className="mx-auto size-14 rounded-full" />
      <Skeleton className="mx-auto h-9 w-48" />
      <Skeleton className="h-44 rounded-3xl" />
      <Skeleton className="h-12 rounded-full" />
    </div>
  );
}
