import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function QueueNotFound() {
  return (
    <EmptyState
      icon="ticket"
      title="Queue not found"
      description="This booking does not exist, or it belongs to someone else."
      action={<ButtonLink href="/scheduled">Back to scheduled</ButtonLink>}
    />
  );
}
