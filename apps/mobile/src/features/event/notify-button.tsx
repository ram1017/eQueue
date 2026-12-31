import { useState } from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { api } from "@/lib/auth/session";
import { notifyErrorMessage } from "./actions";

type NotifyButtonProps = { eventId: string; on: boolean; onChange: (on: boolean) => void };

/** "Notify me when the queue opens": the API emails the person when the host opens it. */
export function NotifyButton({ eventId, on, onChange }: NotifyButtonProps) {
  /** The new setting while it is being saved: shown at once, taken back if saving fails. */
  const [saving, setSaving] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = saving ?? on;

  async function toggle() {
    setSaving(!on);
    setError(null);
    try {
      onChange(await api.setEventNotify(eventId, !on));
    } catch (failure) {
      setError(notifyErrorMessage(failure));
    }
    setSaving(null);
  }

  return (
    <View className="gap-3">
      <Button variant={shown ? "ghost" : "lime"} onPress={() => void toggle()} loading={saving !== null} done={shown && saving === null} pressed={shown}>
        {shown ? "We'll email you" : "Notify me when it opens"}
      </Button>
      <Text aria-live="polite" className="text-center font-body text-xs text-muted">
        {shown
          ? "We'll send one email when the queue opens. Tap again to stop. You can also find it under Activity."
          : "You can join once the host opens the queue."}
      </Text>
      <FormError>{error}</FormError>
    </View>
  );
}
