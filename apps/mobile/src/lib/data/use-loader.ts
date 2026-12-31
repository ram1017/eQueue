import { useFocusEffect } from "expo-router";
import { useCallback, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import type { Loader, LoadState } from "./loader";

export function useLoader<T>(loader: Loader<T>): LoadState<T> {
  return useSyncExternalStore(loader.subscribe, loader.get, loader.get);
}

/** Loads fresh data whenever the screen comes to the front: a visit, a tab switch, or reopening the app. */
export function useReloadOnFocus(reload: () => void): void {
  useFocusEffect(
    useCallback(() => {
      reload();
      const opened = AppState.addEventListener("change", (state) => {
        if (state === "active") reload();
      });
      return () => opened.remove();
    }, [reload]),
  );
}
