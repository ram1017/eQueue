import { createSseReader, type SseMessage } from "./sse";

/** Longest wait between reconnection attempts. */
export const MAX_RETRY_MS = 30_000;

/**
 * The API pings every 15 s, so this much silence means the connection is dead. Phones do not report that by themselves
 * (Wi-Fi to mobile data, a lift), and neither iOS nor Android gives these requests a time limit.
 */
export const SILENCE_MS = 40_000;

/** Wait before reconnection attempt `attempt` (0 = first): 1 s, 2 s, 4 s… up to 30 s, so a down API is not hammered. */
export function retryDelayMs(attempt: number): number {
  return Math.min(MAX_RETRY_MS, 1000 * 2 ** Math.max(0, attempt));
}

type LiveConnectionOptions = {
  /** Starts the request. Aborting the signal must end it. */
  open: (signal: AbortSignal) => Promise<ReadableStream<Uint8Array>>;
  onMessage: (message: SseMessage) => void;
  /** `true` with each message, `false` when the connection is lost. Not called for `close()`. */
  onConnected: (connected: boolean) => void;
};

/** Keeps one live stream open between `open()` and `close()`, connecting again whenever it is lost. */
export function createLiveConnection({ open, onMessage, onConnected }: LiveConnectionOptions) {
  /** The connection in use. Anything still arriving on an older one is ignored. */
  let current: AbortController | null = null;
  let silence: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;

  function disconnect() {
    clearTimeout(silence);
    clearTimeout(retry);
    retry = undefined;
    const connection = current;
    current = null;
    connection?.abort();
  }

  function lost(connection: AbortController) {
    if (connection !== current) return;
    disconnect();
    retry = setTimeout(() => void connect(), retryDelayMs(attempt++));
    onConnected(false);
  }

  async function connect() {
    retry = undefined;
    const connection = new AbortController();
    current = connection;
    const heard = () => {
      clearTimeout(silence);
      silence = setTimeout(() => lost(connection), SILENCE_MS);
    };
    heard();

    const read = createSseReader((message) => {
      if (connection !== current) return;
      attempt = 0;
      onConnected(true);
      onMessage(message);
    });
    try {
      const reader = (await open(connection.signal)).getReader();
      // Streaming: a letter's bytes can be split over two chunks.
      const decoder = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done || connection !== current) break;
        heard();
        read(decoder.decode(value, { stream: true }));
      }
    } catch {
      // Refused, dropped or aborted: all handled below.
    }
    lost(connection);
  }

  return {
    /** Connects now. Does nothing if already connected or about to be. */
    open(): void {
      if (current || retry) return;
      attempt = 0;
      void connect();
    },
    /** Ends the connection, until the next `open()`. */
    close: disconnect,
  };
}
