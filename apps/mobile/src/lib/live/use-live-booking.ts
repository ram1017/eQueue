import type { BookingSummary } from "@equeue/contracts";
import { useFocusEffect } from "expo-router";
import { useCallback, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { api } from "@/lib/auth/session";
import { createLiveBooking, type LiveBookingState } from "./live-booking";

/**
 * The booking, live while its screen is in front and the app is open; it catches up when either comes back. Starts from
 * `initial` and stays with that booking: give the component a `key` of the booking's id if the id can change.
 */
export function useLiveBooking(initial: BookingSummary): LiveBookingState {
  const [live] = useState(() => createLiveBooking(initial, api.openBookingStream));
  useFocusEffect(
    useCallback(() => {
      if (AppState.currentState !== "background") live.open();
      const change = AppState.addEventListener("change", (state) => {
        if (state === "active") live.open();
        // Not on `inactive`: iOS says that for a glance at the notifications.
        if (state === "background") live.close();
      });
      return () => {
        change.remove();
        live.close();
      };
    }, [live]),
  );
  return useSyncExternalStore(live.subscribe, live.get, live.get);
}
