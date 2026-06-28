import { ConvexError } from "convex/values";
import type { QueryCtx, MutationCtx, ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { isDirectorEmail } from "../lib/access";

type AnyCtx = QueryCtx | MutationCtx | ActionCtx;

export async function getCurrentClerkId(ctx: AnyCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError("Unauthenticated");
  }
  return identity.subject;
}

/**
 * Throws ConvexError("Forbidden") unless the caller is signed in via Clerk
 * and has role "admin" or "superadmin" in the users table.
 * Use from public mutations/queries that should only be admin-callable.
 */
export async function requireAdmin(
  ctx: QueryCtx | MutationCtx
): Promise<{ clerkId: string; userId: string }> {
  const clerkId = await getCurrentClerkId(ctx);
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId))
    .unique();
  if (!user || (user.role !== "admin" && user.role !== "superadmin")) {
    throw new ConvexError("Forbidden");
  }
  return { clerkId, userId: user._id };
}

/** Action-context variant: looks up the user via an internal query. */
export async function requireAdminAction(
  ctx: ActionCtx
): Promise<{ clerkId: string }> {
  const clerkId = await getCurrentClerkId(ctx);
  const user = await ctx.runQuery(internal.users.getByClerkIdInternal, {
    clerkId,
  });
  if (!user || (user.role !== "admin" && user.role !== "superadmin")) {
    throw new ConvexError("Forbidden");
  }
  return { clerkId };
}

/**
 * Throws ConvexError("Forbidden") unless the caller is signed in via Clerk
 * AND has role "superadmin" in the users table OR matches a director email
 * in `lib/access.ts`. Director emails are auto-elevated so the gate works
 * even before the Clerk → Convex webhook has populated the user's role.
 */
export async function requireSuperadmin(
  ctx: QueryCtx | MutationCtx
): Promise<{ clerkId: string; userId: string; email: string }> {
  const clerkId = await getCurrentClerkId(ctx);
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId))
    .unique();
  if (!user) {
    throw new ConvexError("Forbidden");
  }
  if (user.role !== "superadmin" && !isDirectorEmail(user.email)) {
    throw new ConvexError("Forbidden");
  }
  return { clerkId, userId: user._id, email: user.email };
}

/** Action-context variant of `requireSuperadmin`. */
export async function requireSuperadminAction(
  ctx: ActionCtx
): Promise<{ clerkId: string; email: string }> {
  const clerkId = await getCurrentClerkId(ctx);
  const user = await ctx.runQuery(internal.users.getByClerkIdInternal, {
    clerkId,
  });
  if (!user) {
    throw new ConvexError("Forbidden");
  }
  if (user.role !== "superadmin" && !isDirectorEmail(user.email)) {
    throw new ConvexError("Forbidden");
  }
  return { clerkId, email: user.email };
}

/**
 * Throws unless the caller is the project director (matched by email,
 * not by `role`, so the gate stays correct even if someone tampers with
 * the users table). Used to lock down role-management mutations.
 */
export async function requireDirectorAction(
  ctx: ActionCtx
): Promise<{ clerkId: string; email: string }> {
  const clerkId = await getCurrentClerkId(ctx);
  const user = await ctx.runQuery(internal.users.getByClerkIdInternal, {
    clerkId,
  });
  if (!user || !isDirectorEmail(user.email)) {
    throw new ConvexError("Only the project director can change user roles");
  }
  return { clerkId, email: user.email };
}
