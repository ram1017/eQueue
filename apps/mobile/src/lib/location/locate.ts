import * as Location from "expo-location";
import type { Place } from "@/features/home/discover";

const MAX_AGE_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 15_000;

/** Roughly where the phone is. The system asks for permission the first time. `null` when the person says no. */
export async function locate(): Promise<Place | null> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return null;
  const recent = await Location.getLastKnownPositionAsync({ maxAge: MAX_AGE_MS });
  const { coords } = recent ?? (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low })));
  return { lat: coords.latitude, lng: coords.longitude };
}

/** Indoors a position can take forever. */
function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("No position in time")), TIMEOUT_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
