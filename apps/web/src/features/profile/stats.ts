import type { BookingStatus } from "@equeue/contracts";

export type ProfileStats = { bookings: number; attended: number; noShows: number };

/**
 * The three profile tiles. Bookings counts every booking, upcoming and past; Attended counts the ones served;
 * No-shows the ones the host marked absent. Leaving a queue yourself is not a no-show.
 */
export function profileStats(bookings: readonly { status: BookingStatus }[]): ProfileStats {
  return {
    bookings: bookings.length,
    attended: bookings.filter((booking) => booking.status === "served").length,
    noShows: bookings.filter((booking) => booking.status === "no_show").length,
  };
}
