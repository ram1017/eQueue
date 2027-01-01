import { useState } from "react";
import { View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { api } from "@/lib/auth/session";
import { leaveCopy, type TrackerState } from "./view-model";

/** "Leave queue" and its confirmation. Nothing happens until the person confirms. */
export function LeaveQueue({ bookingId, state, onLeft }: { bookingId: string; state: TrackerState; onLeft: () => void }) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copy = leaveCopy(state);

  async function leave() {
    setError(null);
    setLeaving(true);
    try {
      await api.leaveQueue(bookingId);
      setOpen(false);
      onLeft();
    } catch {
      setError("Could not leave the queue. Check your connection and try again.");
    }
    setLeaving(false);
  }

  return (
    <>
      <Button
        variant="ghost"
        onPress={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Leave queue
      </Button>
      {/* It does not close while the request is running. */}
      <BottomSheet open={open} onClose={() => !leaving && setOpen(false)} title={copy.title} description={copy.body}>
        <View className="gap-4">
          <FormError>{error}</FormError>
          <View className="flex-row gap-3">
            <Button variant="ghost" onPress={() => setOpen(false)} disabled={leaving} className="flex-1">
              Stay
            </Button>
            <Button variant="danger" onPress={() => void leave()} loading={leaving} className="flex-1">
              Leave queue
            </Button>
          </View>
        </View>
      </BottomSheet>
    </>
  );
}
