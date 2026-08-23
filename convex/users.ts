import {
  action,
  mutation,
  query,
  internalQuery,
  internalMutation,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { requireAdmin, requireDirectorAction } from "./authHelpers";
import { isDirectorEmail } from "../lib/access";

export const upsertFromClerk = mutation({
  args: {
    clerkId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    role: v.union(
      v.literal("student"),
      v.literal("admin"),
      v.literal("superadmin")
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();

    const now = Date.now();

    // The director is identified by email and is always superadmin,
    // regardless of whatever publicMetadata claims.
    const effectiveRole = isDirectorEmail(args.email) ? "superadmin" : args.role;

    if (existing) {
      await ctx.db.patch(existing._id, {
        email: args.email,
        name: args.name,
        role: effectiveRole,
        updatedAt: now,
      });
      return existing._id;
    }

    // Get all active courses to assign to new user
    const activeCourses = await ctx.db
      .query("courses")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    const courseIds = activeCourses.map((c) => c._id);

    return await ctx.db.insert("users", {
      clerkId: args.clerkId,
      email: args.email,
      name: args.name,
      role: effectiveRole,
      courseIds,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const deleteByClerkId = mutation({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();

    if (user) {
      await ctx.db.delete(user._id);
    }
  },
});

export const getByClerkIdInternal = internalQuery({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();
  },
});

export const getByClerkId = query({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();
  },
});

// ── Admin user management ─────────────────────────────────────

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    return users.sort((a, b) => b.updatedAt - a.updatedAt);
  },
});

export const getByIdInternal = internalQuery({
  args: { id: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const setRoleInternal = internalMutation({
  args: {
    userId: v.id("users"),
    role: v.union(
      v.literal("student"),
      v.literal("admin"),
      v.literal("superadmin")
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      role: args.role,
      updatedAt: Date.now(),
    });
  },
});

export const setBannedInternal = internalMutation({
  args: { userId: v.id("users"), banned: v.boolean() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      banned: args.banned,
      updatedAt: Date.now(),
    });
  },
});

export const deleteByIdInternal = internalMutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.userId);
  },
});

export const detachConversationsByClerkId = internalMutation({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    const conversations = await ctx.db
      .query("conversations")
      .withIndex("by_user", (q) => q.eq("userId", args.clerkId))
      .collect();
    for (const c of conversations) {
      await ctx.db.patch(c._id, { userId: undefined });
    }
    return conversations.length;
  },
});

export const setBanned = action({
  args: { userId: v.id("users"), banned: v.boolean() },
  handler: async (ctx, args) => {
    await requireDirectorAction(ctx);

    const target: Doc<"users"> | null = await ctx.runQuery(
      internal.users.getByIdInternal,
      { id: args.userId }
    );
    if (!target) throw new Error("User not found");
    if (isDirectorEmail(target.email)) {
      throw new Error("The director's account can't be banned");
    }

    const secret = process.env.CLERK_SECRET_KEY;
    if (!secret) {
      throw new Error("CLERK_SECRET_KEY is not configured on Convex");
    }

    const action = args.banned ? "ban" : "unban";
    const res = await fetch(
      `https://api.clerk.com/v1/users/${target.clerkId}/${action}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}` },
      }
    );

    if (!res.ok) {
      const body = await res.text();
      throw new Error(
        `Clerk ${action} failed (${res.status}): ${body.slice(0, 200)}`
      );
    }

    if (args.banned) {
      // Revoke any active sessions so the ban kicks in immediately rather
      // than waiting for the existing session token to expire.
      try {
        const sessionsRes = await fetch(
          `https://api.clerk.com/v1/users/${target.clerkId}/sessions/end_all`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${secret}` },
          }
        );
        // Older Clerk API versions used a different path; ignore non-2xx
        // here — the ban itself blocks re-sign-in.
        void sessionsRes;
      } catch {
        // best-effort
      }
    }

    await ctx.runMutation(internal.users.setBannedInternal, {
      userId: args.userId,
      banned: args.banned,
    });
  },
});

export const deleteUser = action({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireDirectorAction(ctx);

    const target: Doc<"users"> | null = await ctx.runQuery(
      internal.users.getByIdInternal,
      { id: args.userId }
    );
    if (!target) throw new Error("User not found");
    if (isDirectorEmail(target.email)) {
      throw new Error("The director's account can't be deleted");
    }

    const secret = process.env.CLERK_SECRET_KEY;
    if (!secret) {
      throw new Error("CLERK_SECRET_KEY is not configured on Convex");
    }

    const res = await fetch(
      `https://api.clerk.com/v1/users/${target.clerkId}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${secret}` },
      }
    );

    if (!res.ok && res.status !== 404) {
      const body = await res.text();
      throw new Error(
        `Clerk delete failed (${res.status}): ${body.slice(0, 200)}`
      );
    }

    // Strip the now-deleted clerkId from any conversations that referenced
    // it. Chat content stays for aggregate analytics, but the identity link
    // is severed.
    await ctx.runMutation(internal.users.detachConversationsByClerkId, {
      clerkId: target.clerkId,
    });

    await ctx.runMutation(internal.users.deleteByIdInternal, {
      userId: args.userId,
    });
  },
});

export const setRole = action({
  args: {
    userId: v.id("users"),
    role: v.union(
      v.literal("student"),
      v.literal("admin"),
      v.literal("superadmin")
    ),
  },
  handler: async (ctx, args) => {
    await requireDirectorAction(ctx);

    const target: Doc<"users"> | null = await ctx.runQuery(
      internal.users.getByIdInternal,
      { id: args.userId }
    );
    if (!target) throw new Error("User not found");

    if (isDirectorEmail(target.email)) {
      throw new Error("The director's role is fixed and can't be changed here");
    }

    if (args.role === "superadmin") {
      throw new Error("Only the director can hold the superadmin role");
    }

    const secret = process.env.CLERK_SECRET_KEY;
    if (!secret) {
      throw new Error("CLERK_SECRET_KEY is not configured on Convex");
    }

    const res = await fetch(
      `https://api.clerk.com/v1/users/${target.clerkId}/metadata`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ public_metadata: { role: args.role } }),
      }
    );

    if (!res.ok) {
      const body = await res.text();
      throw new Error(
        `Clerk metadata update failed (${res.status}): ${body.slice(0, 200)}`
      );
    }

    await ctx.runMutation(internal.users.setRoleInternal, {
      userId: args.userId,
      role: args.role,
    });
  },
});
