import { describe, it, expect } from "vitest";
import type { UIMessage } from "ai";
import { messagesSignature } from "./history-sync";

// Minimal UIMessage builders — only the fields messagesSignature reads.
function textMsg(id: string, role: "user" | "assistant", text: string): UIMessage {
  return { id, role, parts: [{ type: "text", text }] } as UIMessage;
}

describe("messagesSignature", () => {
  it("treats two empty lists as equal (the render-loop case)", () => {
    // The bug: rebuilding an empty conversation produced setMessages([]) with
    // a fresh array every render. Equal signatures let the effect skip the
    // write, so it settles instead of looping.
    expect(messagesSignature([])).toBe(messagesSignature([]));
  });

  it("is stable across rebuilds of the same content (settles after first write)", () => {
    const a = [textMsg("m1", "user", "hi"), textMsg("m2", "assistant", "hello")];
    const b = [textMsg("m1", "user", "hi"), textMsg("m2", "assistant", "hello")];
    // Different array/object identities, same content → same signature, so a
    // re-run of the effect after setMessages won't write again.
    expect(messagesSignature(a)).toBe(messagesSignature(b));
  });

  it("differs when a client-generated id is swapped for the Convex id", () => {
    const before = [textMsg("client-abc", "assistant", "answer")];
    const after = [textMsg("convex-xyz", "assistant", "answer")];
    // The post-stream resync must still fire so feedback buttons can find the
    // persisted message.
    expect(messagesSignature(before)).not.toBe(messagesSignature(after));
  });

  it("differs when Convex has more rows than useChat (catch-up rebuild)", () => {
    const behind = [textMsg("m1", "user", "hi")];
    const ahead = [textMsg("m1", "user", "hi"), textMsg("m2", "assistant", "hello")];
    expect(messagesSignature(behind)).not.toBe(messagesSignature(ahead));
  });

  it("differs when assistant text changes", () => {
    const a = [textMsg("m1", "assistant", "first")];
    const b = [textMsg("m1", "assistant", "second")];
    expect(messagesSignature(a)).not.toBe(messagesSignature(b));
  });

  it("differs when non-text parts (sources/verified/followups) appear", () => {
    const plain = [textMsg("m1", "assistant", "answer")];
    const withSources = [
      {
        id: "m1",
        role: "assistant",
        parts: [
          { type: "text", text: "answer" },
          { type: "data-sources", data: { sources: [] } },
        ],
      } as UIMessage,
    ];
    expect(messagesSignature(plain)).not.toBe(messagesSignature(withSources));
  });

  it("does not collide across adjacent field boundaries", () => {
    // "userhi" split two ways must not alias into the same signature.
    const a = [textMsg("u", "user" as const, "serhi")];
    const b = [textMsg("us", "user" as const, "erhi")];
    expect(messagesSignature(a)).not.toBe(messagesSignature(b));
  });
});
