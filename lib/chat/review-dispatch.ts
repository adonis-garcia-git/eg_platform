/**
 * Whether the work-review send should fire for the currently-parsed
 * submission.
 *
 * The review request is dispatched from a Convex reactive effect that can
 * re-run for reasons unrelated to a new submission (query result churn, a late
 * render, React Strict Mode's double-invoke). Without a guard those re-runs
 * fire `sendMessage` more than once for a single attachment, so the student
 * gets a duplicate critique — and two concurrent sends on one chat instance
 * interleave their writes and corrupt/truncate the message. This predicate is
 * the single-flight gate:
 *
 *  - only once the upload is parsed (`status === "ready"`),
 *  - never while a send is already in flight (same guard chat sends use), and
 *  - never twice for the same one-time `workId` (idempotency key).
 *
 * The caller records `workId` as the last-sent id immediately before sending,
 * so a re-run with the same submission returns false.
 */
export function shouldSendReview(params: {
  status: string;
  inFlight: boolean;
  lastSentWorkId: string | null;
  workId: string;
}): boolean {
  const { status, inFlight, lastSentWorkId, workId } = params;
  if (status !== "ready") return false;
  if (inFlight) return false;
  if (lastSentWorkId === workId) return false;
  return true;
}
