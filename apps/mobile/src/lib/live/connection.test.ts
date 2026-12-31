import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLiveConnection, MAX_RETRY_MS, retryDelayMs, SILENCE_MS } from "./connection";

type Stream = { send: (text: string) => void; sendBytes: (bytes: Uint8Array) => void; end: () => void; fail: () => void; signal: AbortSignal };

/** A server under the test's control. Each connection is a `Stream`; `refuse` makes opening one fail. */
function setup() {
  const streams: Stream[] = [];
  const server = { refuse: false };
  const open = vi.fn(async (signal: AbortSignal) => {
    if (server.refuse) throw new Error("no answer");
    return new ReadableStream<Uint8Array>({
      start(controller) {
        const sendBytes = (bytes: Uint8Array) => controller.enqueue(bytes);
        streams.push({
          sendBytes,
          send: (text) => sendBytes(new TextEncoder().encode(text)),
          end: () => controller.close(),
          fail: () => controller.error(new Error("connection lost")),
          signal,
        });
        signal.addEventListener("abort", () => controller.error(new Error("aborted")));
      },
    });
  });
  const received: string[] = [];
  const onMessage = vi.fn(({ data }: { data: string }) => void received.push(data));
  const onConnected = vi.fn();
  const connection = createLiveConnection({ open, onMessage, onConnected });
  return { connection, server, open, received, onMessage, onConnected, stream: () => streams.at(-1)! };
}

/** Lets the stream's promises settle; no time passes. */
const settle = () => vi.advanceTimersByTimeAsync(0);

describe("createLiveConnection", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("passes messages on as they arrive", async () => {
    const { connection, received, onConnected, stream } = setup();
    connection.open();
    await settle();
    stream().send("data: 4\n\n");
    await settle();
    expect(received).toEqual(["4"]);
    expect(onConnected).toHaveBeenLastCalledWith(true);
    stream().send("data: 3\n\ndata: 2\n\n");
    await settle();
    expect(received).toEqual(["4", "3", "2"]);
  });

  it("keeps a letter whole when its bytes arrive in two pieces", async () => {
    const { connection, received, stream } = setup();
    connection.open();
    await settle();
    const bytes = new TextEncoder().encode("data: ആരതി\n\n");
    stream().sendBytes(bytes.slice(0, 7));
    stream().sendBytes(bytes.slice(7));
    await settle();
    expect(received).toEqual(["ആരതി"]);
  });

  it.each(["end", "fail"] as const)("connects again 1 s after the stream %ss", async (how) => {
    const { connection, open, onConnected, stream } = setup();
    connection.open();
    await settle();
    stream().send("data: 4\n\n");
    await settle();
    stream()[how]();
    await settle();
    expect(onConnected).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(999);
    expect(open).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("waits longer after each failed try, and starts over once a message arrives", async () => {
    const { connection, server, open, stream } = setup();
    server.refuse = true;
    connection.open();
    await settle();
    await vi.advanceTimersByTimeAsync(1000 + 2000 + 4000 - 1);
    expect(open).toHaveBeenCalledTimes(3);
    server.refuse = false;
    await vi.advanceTimersByTimeAsync(1);
    expect(open).toHaveBeenCalledTimes(4);

    stream().send("data: 4\n\n");
    await settle();
    stream().end();
    await vi.advanceTimersByTimeAsync(1000);
    expect(open).toHaveBeenCalledTimes(5);
  });

  it("gives up on a connection that went silent, but not on one that only pings", async () => {
    const { connection, open, onConnected, stream } = setup();
    connection.open();
    await settle();
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(15_000);
      stream().send("event: ping\ndata: \n\n");
      await settle();
    }
    expect(open).toHaveBeenCalledTimes(1);

    const silent = stream();
    await vi.advanceTimersByTimeAsync(SILENCE_MS);
    expect(silent.signal.aborted).toBe(true);
    expect(onConnected).toHaveBeenLastCalledWith(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("closes without trying again, and opens afresh when asked", async () => {
    const { connection, open, received, onConnected, stream } = setup();
    connection.open();
    connection.open();
    await settle();
    expect(open).toHaveBeenCalledTimes(1);
    connection.close();
    expect(stream().signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(10 * MAX_RETRY_MS);
    expect(open).toHaveBeenCalledTimes(1);
    // Leaving on purpose is not a lost connection.
    expect(onConnected).not.toHaveBeenCalled();

    connection.open();
    await settle();
    stream().send("data: 2\n\n");
    await settle();
    expect(received).toEqual(["2"]);
  });

  it("closing while waiting to retry cancels the retry", async () => {
    const { connection, server, open } = setup();
    server.refuse = true;
    connection.open();
    await settle();
    connection.close();
    await vi.advanceTimersByTimeAsync(10 * MAX_RETRY_MS);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("drops the rest of a chunk when a message closes the connection", async () => {
    const { connection, received, onMessage, stream } = setup();
    onMessage.mockImplementation(({ data }) => {
      received.push(data);
      connection.close();
    });
    connection.open();
    await settle();
    stream().send("data: served\n\ndata: late\n\n");
    await settle();
    expect(received).toEqual(["served"]);
  });
});

describe("retryDelayMs", () => {
  it("doubles from 1 s and stops at 30 s", () => {
    expect([0, 1, 2, 3, 4].map(retryDelayMs)).toEqual([1000, 2000, 4000, 8000, 16_000]);
    expect(retryDelayMs(5)).toBe(MAX_RETRY_MS);
    expect(retryDelayMs(50)).toBe(MAX_RETRY_MS);
  });
});
