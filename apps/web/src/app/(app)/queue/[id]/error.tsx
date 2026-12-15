"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function QueueError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <EmptyState
      icon="alert"
      title="Could not load this queue"
      description="Check your connection and try again."
      action={<Button onClick={() => retry()}>Try again</Button>}
    />
  );
}
