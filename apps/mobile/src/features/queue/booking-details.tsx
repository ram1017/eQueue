import type { BookingSummary } from "@equeue/contracts";
import { Text, View } from "react-native";
import { SectionLabel } from "@/components/section-label";
import { formatWhen } from "@/lib/format/time";

/** Facts about the booking, from the booking itself (nothing live in here). */
export function BookingDetails({ booking, nowMs }: { booking: BookingSummary; nowMs: number }) {
  const { event } = booking;
  const rows = [
    { label: "Event code", value: event.code },
    { label: "Venue", value: event.venue },
    { label: "Starts", value: formatWhen(event.startsAt, nowMs) },
    ...(event.maxGroupSize > 1 ? [{ label: "Your group", value: `${booking.partySize} ${booking.partySize === 1 ? "person" : "people"}` }] : []),
    { label: "Booked", value: formatWhen(booking.joinedAt, nowMs) },
  ];

  return (
    <View>
      <SectionLabel>Your booking</SectionLabel>
      <View className="mt-4">
        {rows.map(({ label, value }, index) => (
          <View key={label} className={`flex-row items-baseline justify-between gap-4 pb-3 ${index > 0 ? "border-t border-line pt-3" : ""}`}>
            <Text className="font-body text-sm text-muted">{label}</Text>
            <Text className={index === 0 ? "font-code text-base tracking-widest text-lime" : "shrink text-right font-body-semibold text-base text-text"}>{value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
