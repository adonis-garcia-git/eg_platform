// Turns a raw chat transport error into a message safe to show a student.
//
// The AI SDK's DefaultChatTransport throws `Error(await response.text())` on
// any non-OK response, so for /api/chat HTTP errors the message is the raw
// JSON body (`{"error":"..."}`). Mid-stream failures instead surface the
// plain errorText emitted by the server's stream onError. Anything else
// (network failures, SDK internals) is technical noise a student can't act
// on and must be replaced with the generic fallback.

export const GENERIC_CHAT_ERROR =
  "Sorry — something went wrong while answering. Your question wasn't counted, so please try again.";

const TECHNICAL_PATTERNS =
  /fetch failed|failed to fetch|networkerror|load failed|unexpected token|json|econn|socket|abort|timeout|response body|stream/i;

export function friendlyChatError(
  rawMessage: string | null | undefined
): string {
  const trimmed = rawMessage?.trim();
  if (!trimmed) return GENERIC_CHAT_ERROR;

  if (trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const serverMessage =
        typeof parsed === "object" &&
        parsed !== null &&
        "error" in parsed &&
        typeof (parsed as { error: unknown }).error === "string"
          ? (parsed as { error: string }).error.trim()
          : "";
      if (serverMessage) return serverMessage;
    } catch {
      // Truncated or malformed body — fall through to the generic message.
    }
    return GENERIC_CHAT_ERROR;
  }

  // Plain-text errors (stream errorText). Pass through short human-readable
  // sentences; hide anything that reads as a technical internals dump.
  if (trimmed.length > 300 || !trimmed.includes(" ")) return GENERIC_CHAT_ERROR;
  if (TECHNICAL_PATTERNS.test(trimmed)) return GENERIC_CHAT_ERROR;
  return trimmed;
}
