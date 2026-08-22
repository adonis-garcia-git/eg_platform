import { test } from "node:test";
import assert from "node:assert/strict";
import { friendlyChatError, GENERIC_CHAT_ERROR } from "../lib/chat-errors.ts";

// Regression: burst-limit 429 bodies must surface the server's own copy,
// never the daily-limit banner (the old client hardcoded the daily message
// with "50" for every 429).
test("burst 429 body passes the server's per-minute message through", () => {
  const body = JSON.stringify({
    error: "Slow down — you can ask up to 5 questions per minute.",
  });
  assert.equal(
    friendlyChatError(body),
    "Slow down — you can ask up to 5 questions per minute."
  );
});

test("daily 429 body keeps the course-configured number", () => {
  const body = JSON.stringify({
    error:
      "You've reached the daily question limit (30 questions per day). Please try again tomorrow!",
  });
  assert.equal(
    friendlyChatError(body),
    "You've reached the daily question limit (30 questions per day). Please try again tomorrow!"
  );
});

test("budget-cap 503 body passes through", () => {
  const body = JSON.stringify({
    error:
      "Eggbert is paused for the rest of the month — the course's API budget has been reached. Contact your instructor.",
  });
  assert.match(friendlyChatError(body), /paused for the rest of the month/);
});

// Regression: non-429 errors used to be swallowed entirely. Every failure
// shape must now produce a non-empty, student-readable message.
test("empty / missing messages fall back to the generic banner", () => {
  assert.equal(friendlyChatError(undefined), GENERIC_CHAT_ERROR);
  assert.equal(friendlyChatError(null), GENERIC_CHAT_ERROR);
  assert.equal(friendlyChatError(""), GENERIC_CHAT_ERROR);
  assert.equal(friendlyChatError("   "), GENERIC_CHAT_ERROR);
});

test("JSON body without a usable error field falls back", () => {
  assert.equal(friendlyChatError("{}"), GENERIC_CHAT_ERROR);
  assert.equal(friendlyChatError('{"error":""}'), GENERIC_CHAT_ERROR);
  assert.equal(friendlyChatError('{"error":42}'), GENERIC_CHAT_ERROR);
});

test("malformed / truncated JSON body falls back", () => {
  assert.equal(friendlyChatError('{"error":"Slow do'), GENERIC_CHAT_ERROR);
});

test("technical plain-text errors are hidden behind the generic banner", () => {
  assert.equal(friendlyChatError("fetch failed"), GENERIC_CHAT_ERROR);
  assert.equal(
    friendlyChatError("TypeError: Failed to fetch"),
    GENERIC_CHAT_ERROR
  );
  assert.equal(
    friendlyChatError("The response body is empty."),
    GENERIC_CHAT_ERROR
  );
  assert.equal(friendlyChatError("ECONNREFUSED"), GENERIC_CHAT_ERROR);
});

test("short human-readable stream errorText passes through", () => {
  assert.equal(
    friendlyChatError("Eggbert hit a snag generating this answer. Please try again."),
    "Eggbert hit a snag generating this answer. Please try again."
  );
});

test("overlong plain text falls back", () => {
  assert.equal(friendlyChatError("word ".repeat(100)), GENERIC_CHAT_ERROR);
});
