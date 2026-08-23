/**
 * Emails of project superadmins — the accounts permitted to grant or revoke
 * admin roles via the in-app Users page and to access the Settings page.
 * Mirrored in Convex via `requireDirectorAction` / `requireSuperadmin` and
 * in `middleware.ts` for routing-level enforcement.
 *
 * Add or remove emails here to change who has superadmin access.
 */
export const DIRECTOR_EMAILS: readonly string[] = [
  "arg9555@nyu.edu", // developer / project lead
  "ijp232@nyu.edu", // Director of General Engineering, NYU Tandon
];

const NORMALIZED_DIRECTORS = new Set(
  DIRECTOR_EMAILS.map((e) => e.trim().toLowerCase())
);

export function isDirectorEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return NORMALIZED_DIRECTORS.has(email.trim().toLowerCase());
}
