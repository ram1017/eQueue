import Constants from "expo-constants";
import { fetch } from "expo/fetch";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";
import { apiBaseUrl } from "@/lib/api/base-url";
import { createApi } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { createSessionStore, type SessionState } from "./session-store";

const KEY = "equeue.session";

/** The app's one session, kept in the phone's encrypted storage (Keychain on iOS, Keystore on Android). */
export const session = createSessionStore({
  read: () => SecureStore.getItemAsync(KEY),
  write: (value) => SecureStore.setItemAsync(KEY, value),
  clear: () => SecureStore.deleteItemAsync(KEY),
});

export const api = createApi({
  baseUrl: () => apiBaseUrl({ configured: process.env.EXPO_PUBLIC_API_URL, devHost: Constants.expoConfig?.hostUri }),
  getToken: () => {
    const state = session.get();
    return state.status === "signed-in" ? state.token : null;
  },
  onTokenRefused: (token) => void session.signOut(token),
  // Expo's fetch can read an answer while it is still arriving, which the live updates need; React Native's cannot.
  fetchFn: fetch,
});

export function useSession(): SessionState {
  return useSyncExternalStore(session.subscribe, session.get, session.get);
}

/** At launch: reopens the saved session at once, then checks it with the API in the background. */
export async function startSession(): Promise<void> {
  await session.restore();
  const state = session.get();
  if (state.status !== "signed-in") return;
  try {
    await session.updateMe(state.token, await api.getMe());
  } catch {
    // Offline: stay signed in with what was saved. A refused token has already signed the person out.
  }
}

/** Ends the session on the server, then here. A 401 means it had already ended, which is what we want anyway. */
export async function logOut(): Promise<void> {
  try {
    await api.logout();
  } catch (error) {
    if (!(error instanceof ApiRequestError && error.status === 401)) throw error;
  }
  await session.signOut();
}
