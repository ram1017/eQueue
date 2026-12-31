import type { DiscoverEvent } from "@equeue/contracts";
import { describe, expect, it, vi } from "vitest";
import { createDiscover, type Place } from "./discover";

const events = (...ids: string[]) => ids.map((id) => ({ id }) as DiscoverEvent);
const HERE: Place = { lat: 8.52, lng: 76.94 };

function setup(locate: () => Promise<Place | null> = async () => HERE) {
  const load = vi.fn(async (near?: Place) => (near ? events("near") : events("trending")));
  const locateSpy = vi.fn(locate);
  return { load, locate: locateSpy, discover: createDiscover({ load, locate: locateSpy }) };
}

describe("createDiscover", () => {
  it("loads suggestions without ever asking for the location", async () => {
    const { discover, locate } = setup();
    await discover.reload();
    await discover.refresh();
    expect(discover.list.get().data).toEqual(events("trending"));
    expect(locate).not.toHaveBeenCalled();
  });

  it("asks for the location on the tap, then shows events near it", async () => {
    const { discover, load } = setup();
    const done = discover.showNear();
    expect(discover.getNear()).toBe("locating");
    await done;
    expect(discover.getNear()).toBe("on");
    expect(load).toHaveBeenLastCalledWith(HERE);
    expect(discover.list.get().data).toEqual(events("near"));
  });

  it("keeps the nearby list when the tab is opened again, and asks for a new location only when pulled down", async () => {
    const { discover, locate } = setup();
    await discover.showNear();
    await discover.reload();
    expect(discover.list.get().data).toEqual(events("near"));
    expect(locate).toHaveBeenCalledTimes(1);
    await discover.refresh();
    expect(locate).toHaveBeenCalledTimes(2);
  });

  it("says so when the location is not allowed, and keeps the suggestions", async () => {
    const { discover } = setup(async () => null);
    await discover.reload();
    await discover.showNear();
    expect(discover.getNear()).toBe("denied");
    expect(discover.list.get().data).toEqual(events("trending"));
  });

  it("can be tried again after a failure", async () => {
    let fail = true;
    const { discover } = setup(async () => {
      if (fail) throw new Error("no position");
      return HERE;
    });
    await discover.showNear();
    expect(discover.getNear()).toBe("failed");
    fail = false;
    await discover.showNear();
    expect(discover.getNear()).toBe("on");
  });

  it("a slow answer without the location does not replace the nearby list", async () => {
    let answer!: (list: DiscoverEvent[]) => void;
    const load = vi.fn((near?: Place) => (near ? Promise.resolve(events("near")) : new Promise<DiscoverEvent[]>((resolve) => (answer = resolve))));
    const discover = createDiscover({ load, locate: async () => HERE });
    const slow = discover.reload();
    await discover.showNear();
    answer(events("trending"));
    await slow;
    expect(discover.list.get().data).toEqual(events("near"));
  });
});
