/**
 * Email of the project director — the sole account permitted to grant or
 * revoke admin roles via the in-app Users page. Mirrored in Convex via
 * the `requireDirectorAction` helper for server-side enforcement.
 *
 * ⚠️ PRE-PRODUCTION ACTION REQUIRED ⚠️
 * Currently set to a developer account for local testing. Before shipping
 * to production this MUST be changed to "ijp232@nyu.edu" (the actual
 * General Engineering director's NYU email). See docs/DEPLOYMENT.md →
 * "Pre-production checklist" for the full handoff list.
 */
export const DIRECTOR_EMAIL = "arg9555@nyu.edu"; // TODO(prod): -> "ijp232@nyu.edu"

export function isDirectorEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === DIRECTOR_EMAIL;
}
