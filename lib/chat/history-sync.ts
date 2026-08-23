import type { UIMessage } from "ai";

/**
 * A stable content signature for a UIMessage list.
 *
 * Two lists that would render identically produce the same signature, so the
 * history-sync effect in `chat-interface.tsx` can skip `setMessages` when a
 * full rebuild would just reproduce what's already on screen.
 *
 * Why this exists: that effect lists `messages` as a dependency and, in its
 * rebuild branch, called `setMessages(uiMessages)` unconditionally. When a
 * conversation has no messages yet (e.g. the attachment/work-review flow
 * commits `conversationId` before the first exchange exists), the rebuild
 * produces `[]` and `setMessages([])` hands React a brand-new empty array
 * every render — a new identity retriggers the effect, which calls
 * `setMessages([])` again, looping until React throws "Maximum update depth
 * exceeded". Gating the write on a signature change breaks that cycle without
 * suppressing any real rebuild (initial load / catching up to Convex always
 * differ in length, id, or text).
 *
 * The signature is intentionally coarse — message id, role, concatenated text,
 * and the ordered list of non-text part types. That is enough to detect every
 * meaningful rebuild while ignoring array-identity churn.
 */
export function messagesSignature(messages: readonly UIMessage[]): string {
  return messages
    .map((m) => {
      let text = "";
      const extras: string[] = [];
      for (const part of m.parts) {
        const type = (part as { type?: string }).type;
        if (type === "text") {
          text += (part as { text?: string }).text ?? "";
        } else if (type) {
          extras.push(type);
        }
      }
      // Newlines separate fields (and rows, below); ids, roles, and part
      // types never contain them, so the joined string stays unambiguous.
      return [m.id, m.role, extras.join(","), text].join("\n");
    })
    .join("\n\n");
}
