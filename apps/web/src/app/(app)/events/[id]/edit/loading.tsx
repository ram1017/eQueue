import { Skeleton } from "@/components/ui/skeleton";

export default function EditDraftLoading() {
  return (
    <div aria-hidden className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <Skeleton className="size-11 rounded-full" />
        <Skeleton className="h-8 w-56" />
      </div>
      <Skeleton className="h-[42rem] rounded-3xl" />
    </div>
  );
}
