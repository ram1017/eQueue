import { type AppSession, AppSessionSchema, type Me } from "@equeue/contracts";

export type SessionState = { status: "loading" } | { status: "signed-out" } | ({ status: "signed-in" } & AppSession);

/** Where the session is kept between launches. */
export interface SessionStorage {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  clear(): Promise<void>;
}

export type SessionStore = ReturnType<typeof createSessionStore>;

/**
 * Who is signed in on this phone. `me` is saved next to the token, so the app opens at once, even offline.
 * Changes name the token they are about: a slow answer to an earlier session must not touch the current one.
 */
export function createSessionStore(storage: SessionStorage) {
  let state: SessionState = { status: "loading" };
  const listeners = new Set<() => void>();
  let lastSave: Promise<void> = Promise.resolve();

  function set(next: SessionState) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  /** One at a time and in order, so a slow save cannot land after signing out. */
  function save(task: () => Promise<void>): Promise<void> {
    // A failed save only means signing in again after a restart, which is no reason to stop the person now.
    lastSave = lastSave.then(task).catch(() => undefined);
    return lastSave;
  }

  function signIn(session: AppSession): Promise<void> {
    set({ status: "signed-in", ...session });
    return save(() => storage.write(JSON.stringify(session)));
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Once, at launch: back to where the person was. */
    async restore(): Promise<void> {
      try {
        const saved = await storage.read();
        if (saved === null) return set({ status: "signed-out" });
        set({ status: "signed-in", ...AppSessionSchema.parse(JSON.parse(saved)) });
      } catch {
        set({ status: "signed-out" });
        await save(() => storage.clear());
      }
    },
    signIn,
    async updateMe(token: string, me: Me): Promise<void> {
      if (state.status === "signed-in" && state.token === token) await signIn({ token, me });
    },
    /** Forgets the session on this phone. With `token`: only if that is still the current one. */
    async signOut(token?: string): Promise<void> {
      if (token !== undefined && !(state.status === "signed-in" && state.token === token)) return;
      set({ status: "signed-out" });
      await save(() => storage.clear());
    },
  };
}

export type Stage = "loading" | "sign-in" | "name" | "app";

/** Which screens the person may see. A new account has no name yet and is asked for one first, like on the web. */
export function stageOf(state: SessionState): Stage {
  if (state.status === "loading") return "loading";
  if (state.status === "signed-out") return "sign-in";
  return state.me.name === null ? "name" : "app";
}
