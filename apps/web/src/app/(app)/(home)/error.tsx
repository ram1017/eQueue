"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/** Shown in place of a tab's content when loading fails. The greeting and tabs stay usable. */
export default function HomeError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <EmptyState
      icon="alert"
      title="Could not load this"
      description="Check your connection and try again."
      action={<Button onClick={() => retry()}>Try again</Button>}
    />
  );
}
