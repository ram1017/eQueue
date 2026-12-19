import { Skeleton } from "@/components/ui/skeleton";
import { getMe } from "@/lib/api";
import { displayName } from "@/lib/format/person";
import { GreetingText } from "./greeting-text";

/** Fetches the user, then hands the name to the client greeting. Render inside Suspense. */
export async function HomeGreeting() {
  const me = await getMe();
  return <GreetingText name={displayName(me.name)} />;
}

export function GreetingSkeleton() {
  return (
    <div aria-hidden>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-2 h-9 w-40 sm:h-10 xl:h-12" />
    </div>
  );
}
