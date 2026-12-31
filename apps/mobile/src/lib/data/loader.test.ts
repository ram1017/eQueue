import { describe, expect, it, vi } from "vitest";
import { networkError } from "@/lib/api/errors";
import { createLoader } from "./loader";

describe("createLoader", () => {
  it("starts empty, then holds what loaded and when", async () => {
    const loader = createLoader(async () => ["a"], () => 1000);
    expect(loader.get()).toEqual({ data: null, loadedAt: 0, error: null });
    await loader.reload();
    expect(loader.get()).toEqual({ data: ["a"], loadedAt: 1000, error: null });
  });

  it("keeps the last data when loading again fails, and clears the error once it works", async () => {
    const fetchData = vi.fn<() => Promise<string>>().mockResolvedValueOnce("a").mockRejectedValueOnce(networkError()).mockResolvedValueOnce("b");
    const loader = createLoader(fetchData, () => 1000);
    await loader.reload();
    await loader.reload();
    expect(loader.get()).toEqual({ data: "a", loadedAt: 1000, error: "offline" });
    await loader.reload();
    expect(loader.get()).toMatchObject({ data: "b", error: null });
  });

  it("tells a failure of ours apart from no connection", async () => {
    const loader = createLoader(() => Promise.reject(new Error("bad answer")));
    await loader.reload();
    expect(loader.get()).toMatchObject({ data: null, error: "failed" });
  });

  it("sends one request when asked twice at the same time", async () => {
    const fetchData = vi.fn(async () => "a");
    const loader = createLoader(fetchData);
    await Promise.all([loader.reload(), loader.reload()]);
    expect(fetchData).toHaveBeenCalledTimes(1);
    await loader.reload();
    expect(fetchData).toHaveBeenCalledTimes(2);
  });

  it("tells listeners until they stop listening", async () => {
    const loader = createLoader(async () => "a");
    const listener = vi.fn();
    const stop = loader.subscribe(listener);
    await loader.reload();
    stop();
    await loader.reload();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
