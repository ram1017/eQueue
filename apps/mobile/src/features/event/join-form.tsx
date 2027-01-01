import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { FormError } from "@/components/form-error";
import { Stepper } from "@/components/stepper";
import { api } from "@/lib/auth/session";
import { joinResult } from "./actions";
import { JoinButton } from "./join-button";
import { Seats } from "./seats";

/** Long enough to see "You're in" before the page changes. */
const DONE_MS = 900;

type JoinFormProps = {
  code: string;
  maxGroupSize: number;
  /** The place is taken and shown on the button: time to open it. */
  onJoined: (bookingId: string) => void;
};

/** How many of you, then "Join queue". */
export function JoinForm({ code, maxGroupSize, onJoined }: JoinFormProps) {
  const [partySize, setPartySize] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bookingId, setBookingId] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingId) return;
    const timer = setTimeout(() => onJoined(bookingId), DONE_MS);
    return () => clearTimeout(timer);
  }, [bookingId, onJoined]);

  async function join() {
    setError(null);
    setBusy(true);
    const result = await joinResult(api.joinQueue(code, partySize));
    setBusy(false);
    if ("error" in result) setError(result.error);
    // Already in this queue: nothing to celebrate, just open it.
    else if (result.isNew) setBookingId(result.bookingId);
    else onJoined(result.bookingId);
  }

  const state = bookingId ? "done" : busy ? "busy" : "idle";
  return (
    <View className="gap-4">
      <View>
        <Text className="mb-2 font-body-medium text-sm text-muted">How many of you?</Text>
        <Stepper label="How many of you?" value={partySize} onChange={setPartySize} min={1} max={maxGroupSize} unit="people" disabled={state !== "idle"} />
        {/* One bar per person only while they fit; past that the number says it. */}
        {maxGroupSize > 1 && maxGroupSize <= 10 && <Seats taken={partySize} total={maxGroupSize} />}
      </View>
      <JoinButton state={state} onPress={() => void join()} />
      <FormError>{error}</FormError>
    </View>
  );
}
