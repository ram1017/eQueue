import { describe, expect, it } from "vitest";
import { createSseReader, type SseMessage } from "./sse";

/** What the reader makes of these pieces of text, in the order they arrive. */
function read(...chunks: string[]): SseMessage[] {
  const messages: SseMessage[] = [];
  const push = createSseReader((message) => messages.push(message));
  chunks.forEach(push);
  return messages;
}

describe("createSseReader", () => {
  it("reads what our API writes: a blank line first, then named messages", () => {
    expect(read('\nevent: booking\nid: 1\ndata: {"ahead":4}\n\nevent: ping\nid: 2\ndata: \n\n')).toEqual([
      { event: "booking", data: '{"ahead":4}' },
      { event: "ping", data: "" },
    ]);
  });

  it("waits for the rest of a message that arrives in pieces, wherever it is cut", () => {
    const text = 'event: booking\ndata: {"name":"Evening Aarti"}\n\n';
    expect(read(...text)).toEqual([{ event: "booking", data: '{"name":"Evening Aarti"}' }]);
    expect(read(text.slice(0, -1))).toEqual([]);
  });

  it("joins data written over several lines", () => {
    expect(read("data: {\ndata: }\n\n")).toEqual([{ event: "message", data: "{\n}" }]);
  });

  it("accepts Windows line ends, and a value without a space after the colon", () => {
    expect(read("event:booking\r\ndata:1\r", "\n\r\n")).toEqual([{ event: "booking", data: "1" }]);
  });

  it("skips comments and messages without data, and does not carry their name over", () => {
    expect(read(": hello\n\nevent: booking\n\ndata: 1\n\n")).toEqual([{ event: "message", data: "1" }]);
  });
});
