import { describe, expect, it, vi } from "vitest";
import { createSessionStore, type SessionStorage, stageOf } from "./session-store";

const ME = { id: "0190a8c0-0000-7000-8000-000000000001", name: "Asha", verified: true, notifyEmail: "asha@example.com" };

/** The phone's encrypted storage, in memory. */
function memoryStorage(initial: string | null = null) {
  const box = { value: initial };
  const storage: SessionStorage = {
    read: async () => box.value,
    write: async (value) => void (box.value = value),
    clear: async () => void (box.value = null),
  };
  return { box, storage };
}

describe("session store", () => {
  it("starts loading, then signed out when nothing is saved", async () => {
    const store = createSessionStore(memoryStorage().storage);
    expect(store.get().status).toBe("loading");
    await store.restore();
    expect(store.get().status).toBe("signed-out");
  });

  it("is still signed in after the app restarts", async () => {
    const { storage } = memoryStorage();
    await createSessionStore(storage).signIn({ token: "t1", me: ME });

    const reopened = createSessionStore(storage);
    await reopened.restore();
    expect(reopened.get()).toEqual({ status: "signed-in", token: "t1", me: ME });
  });

  it.each(["not json", "{}", '{"token":"","me":null}'])("treats damaged storage %j as signed out, and clears it", async (saved) => {
    const { box, storage } = memoryStorage(saved);
    const store = createSessionStore(storage);
    await store.restore();
    expect(store.get().status).toBe("signed-out");
    expect(box.value).toBeNull();
  });

  it("is signed out, not stuck loading, when the storage cannot be read", async () => {
    const store = createSessionStore({ ...memoryStorage().storage, read: () => Promise.reject(new Error("keystore")) });
    await store.restore();
    expect(store.get().status).toBe("signed-out");
  });

  it("signs in for now even when the token cannot be saved", async () => {
    const store = createSessionStore({ ...memoryStorage().storage, write: () => Promise.reject(new Error("full")) });
    await store.signIn({ token: "t1", me: ME });
    expect(store.get().status).toBe("signed-in");
  });

  it("signing out forgets the token on the phone too", async () => {
    const { box, storage } = memoryStorage();
    const store = createSessionStore(storage);
    await store.signIn({ token: "t1", me: ME });
    await store.signOut();
    expect(store.get().status).toBe("signed-out");
    expect(box.value).toBeNull();
  });

  it("a slow save cannot bring a session back after signing out", async () => {
    const { box, storage } = memoryStorage();
    const slow = { ...storage, write: (value: string) => new Promise<void>((done) => setTimeout(() => done(storage.write(value)), 10)) };
    const store = createSessionStore(slow);
    await Promise.all([store.signIn({ token: "t1", me: ME }), store.signOut()]);
    expect(box.value).toBeNull();
  });

  it("ignores a late refusal or answer that belongs to an earlier token", async () => {
    const store = createSessionStore(memoryStorage().storage);
    await store.signIn({ token: "new", me: ME });
    await store.signOut("old");
    await store.updateMe("old", { ...ME, name: "Someone else" });
    expect(store.get()).toEqual({ status: "signed-in", token: "new", me: ME });
  });

  it("saves a new name and tells the screens", async () => {
    const { box, storage } = memoryStorage();
    const store = createSessionStore(storage);
    await store.signIn({ token: "t1", me: { ...ME, name: null } });
    const listener = vi.fn();
    store.subscribe(listener);
    await store.updateMe("t1", ME);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(JSON.parse(box.value!).me.name).toBe("Asha");
  });
});

describe("stageOf", () => {
  it("decides which screens a person may see", () => {
    expect(stageOf({ status: "loading" })).toBe("loading");
    expect(stageOf({ status: "signed-out" })).toBe("sign-in");
    expect(stageOf({ status: "signed-in", token: "t", me: { ...ME, name: null } })).toBe("name");
    expect(stageOf({ status: "signed-in", token: "t", me: ME })).toBe("app");
  });
});
