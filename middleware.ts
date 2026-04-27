import {
  clerkClient,
  clerkMiddleware,
  createRouteMatcher,
} from "@clerk/nextjs/server";

const isAdminRoute = createRouteMatcher(["/admin(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (!isAdminRoute(req)) return;

  const { userId, sessionClaims } = await auth.protect();

  // Primary path: read role from the session token (requires Clerk session
  // template to include `{"metadata": "{{user.public_metadata}}"}`).
  const claimRole = (
    sessionClaims?.metadata as { role?: string } | undefined
  )?.role;
  if (claimRole === "admin" || claimRole === "superadmin") return;

  // Fallback: session token didn't carry publicMetadata. Look up the user
  // directly so this works even if the Clerk session template wasn't
  // customized.
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    const role = (user.publicMetadata as { role?: string } | undefined)?.role;
    if (role === "admin" || role === "superadmin") return;
  } catch {
    // fall through to redirect
  }

  return Response.redirect(new URL("/?unauthorized=true", req.url));
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
