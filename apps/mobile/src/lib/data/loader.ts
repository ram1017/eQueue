import { ApiRequestError } from "@/lib/api/errors";

export type LoadState<T> = {
  /** What loaded last. Kept while loading again, and when that fails. */
  data: T | null;
  /** When `data` arrived, in epoch ms: the "now" for its words ("Today", "Tomorrow"). */
  loadedAt: number;
  /** Why the latest try failed. */
  error: "offline" | "failed" | null;
};

export type Loader<T> = ReturnType<typeof createLoader<T>>;

/** One thing a screen shows from the API, kept between visits so coming back to a tab is instant. */
export function createLoader<T>(fetchData: () => Promise<T>, now: () => number = Date.now) {
  let state: LoadState<T> = { data: null, loadedAt: 0, error: null };
  let running: Promise<void> | null = null;
  /** Goes up when newer data is put in, so a slower answer to an earlier request is dropped. */
  let version = 0;
  const listeners = new Set<() => void>();

  function set(next: LoadState<T>) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  async function run() {
    const started = version;
    try {
      const data = await fetchData();
      if (started === version) set({ data, loadedAt: now(), error: null });
    } catch (error) {
      if (started !== version) return;
      set({ ...state, error: error instanceof ApiRequestError && error.code === "NETWORK" ? "offline" : "failed" });
    } finally {
      running = null;
    }
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Shows data that came another way, instead of whatever is still loading. */
    put(data: T): void {
      version++;
      set({ data, loadedAt: now(), error: null });
    },
    /** Loads again. Asking while one is on its way waits for that one instead of sending another. */
    reload(): Promise<void> {
      running ??= run();
      return running;
    },
  };
}
