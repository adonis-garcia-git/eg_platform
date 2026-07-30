import {
  clerkClient,
  clerkMiddleware,
  createRouteMatcher,
} from "@clerk/nextjs/server";
import { isDirectorEmail } from "@/lib/access";

const ALLOWED_EMAIL_DOMAIN = "nyu.edu";

const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sso-callback(.*)",
  "/api/health",
  // Eval harness endpoints self-protect: a shared EVAL_SECRET for the nightly
  // cron, or a Clerk admin check inside the handler for manual runs. They must
  // bypass the global auth gate so the headless cron can reach them.
  "/api/eval(.*)",
  // Cache pre-warm is called headlessly by the Convex cron with the same
  // shared secret (see app/api/prewarm/route.ts).
  "/api/prewarm(.*)",
]);

const isAdminRoute = createRouteMatcher(["/admin(.*)"]);
const isSuperadminRoute = createRouteMatcher(["/admin/settings(.*)"]);

function emailDomainOk(email: string | null | undefined): boolean {
  if (!email) return false;
  const at = email.lastIndexOf("@");
  if (at === -1) return false;
  return email.slice(at + 1).toLowerCase() === ALLOWED_EMAIL_DOMAIN;
}

async function fetchEmailAndRole(
  userId: string
): Promise<{ email: string | null; role: string | null }> {
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    const primary = user.emailAddresses.find(
      (e) => e.id === user.primaryEmailAddressId
    );
    const email = primary?.emailAddress ?? null;
    const role =
      (user.publicMetadata as { role?: string } | undefined)?.role ?? null;
    return { email, role };
  } catch {
    return { email: null, role: null };
  }
}

export default clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) return;

  const { userId, sessionId, sessionClaims } = await auth.protect();

  // Try the JWT first — works if your Clerk session template exposes
  // `email` and `metadata` (recommended for cost; one fewer Clerk API call
  // per request). Falls back to a user lookup if the claims aren't present.
  let email =
    (sessionClaims as { email?: string } | undefined)?.email ?? null;
  let role =
    (sessionClaims?.metadata as { role?: string } | undefined)?.role ?? null;

  if (!email || (isAdminRoute(req) && !role)) {
    const fetched = await fetchEmailAndRole(userId);
    email = email ?? fetched.email;
    role = role ?? fetched.role;
  }

  // Domain gate (applies to every authenticated, non-public route).
  if (!emailDomainOk(email)) {
    if (sessionId) {
      try {
        const client = await clerkClient();
        await client.sessions.revokeSession(sessionId);
      } catch {
        // ignore — the redirect below still moves them off the gated page
      }
    }
    const url = new URL("/sign-in", req.url);
    url.searchParams.set("error", "email_domain");
    return Response.redirect(url);
  }

  // Director emails are always treated as superadmin, regardless of whether
  // Clerk publicMetadata has been set yet. Keeps the gate working before the
  // Clerk → Convex webhook (or manual role assignment) has run.
  const effectiveRole = isDirectorEmail(email) ? "superadmin" : role;

  // Settings is superadmin-only.
  if (isSuperadminRoute(req)) {
    if (effectiveRole === "superadmin") return;
    return Response.redirect(new URL("/admin/dashboard?unauthorized=true", req.url));
  }

  // Admin role gate.
  if (isAdminRoute(req)) {
    if (effectiveRole === "admin" || effectiveRole === "superadmin") return;
    return Response.redirect(new URL("/?unauthorized=true", req.url));
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
