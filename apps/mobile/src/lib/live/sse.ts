export type SseMessage = { event: string; data: string };

/**
 * Reads Server-Sent Events: text the server keeps adding to, one message per block of lines, with a blank line after
 * each. Browsers have `EventSource` for this; React Native does not. Give the returned function each piece of text as it
 * arrives, cut anywhere.
 */
export function createSseReader(onMessage: (message: SseMessage) => void): (text: string) => void {
  let rest = "";
  let event = "";
  let data: string[] = [];

  function readLine(line: string) {
    if (line === "") {
      if (data.length > 0) onMessage({ event: event || "message", data: data.join("\n") });
      event = "";
      data = [];
      return;
    }
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
    // Everything else is a comment (no field name) or not used here (`id`, `retry`).
    if (field === "event") event = value;
    if (field === "data") data.push(value);
  }

  return (text) => {
    const lines = (rest + text).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) readLine(line.replace(/\r$/, ""));
  };
}
