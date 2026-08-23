import { describe, it, expect } from "vitest";
import { shouldSendReview } from "./review-dispatch";

describe("shouldSendReview (work-review single-flight gate)", () => {
  const base = {
    status: "ready",
    inFlight: false,
    lastSentWorkId: null as string | null,
    workId: "work-1",
  };

  it("dispatches once when parsed, idle, and not yet sent", () => {
    expect(shouldSendReview(base)).toBe(true);
  });

  it("does not dispatch before parsing finishes", () => {
    expect(shouldSendReview({ ...base, status: "parsing" })).toBe(false);
    expect(shouldSendReview({ ...base, status: "reviewing" })).toBe(false);
    expect(shouldSendReview({ ...base, status: "error" })).toBe(false);
  });

  it("does not dispatch while a send is already in flight", () => {
    expect(shouldSendReview({ ...base, inFlight: true })).toBe(false);
  });

  it("does not re-dispatch the same submission (idempotency key)", () => {
    // This is the duplicate-response guard: a re-run of the reactive effect
    // for a workId already sent must be a no-op.
    expect(shouldSendReview({ ...base, lastSentWorkId: "work-1" })).toBe(false);
  });

  it("dispatches a genuinely new submission after a prior one", () => {
    expect(shouldSendReview({ ...base, lastSentWorkId: "work-1", workId: "work-2" })).toBe(true);
  });
});
