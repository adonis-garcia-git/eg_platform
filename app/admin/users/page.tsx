"use client";

import { useMemo, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { useUser } from "@clerk/nextjs";
import {
  Ban,
  Loader2,
  Shield,
  ShieldCheck,
  Trash2,
  Undo2,
  User as UserIcon,
} from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { AdminHeader } from "@/components/admin/admin-header";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { isDirectorEmail } from "@/lib/access";
import { cn } from "@/lib/utils";

type Role = "student" | "admin" | "superadmin";

const ROLE_BADGE: Record<
  Role,
  { bg: string; text: string; label: string; Icon: typeof UserIcon }
> = {
  student: {
    bg: "var(--secondary)",
    text: "var(--muted-foreground)",
    label: "Student",
    Icon: UserIcon,
  },
  admin: {
    bg: "var(--accent)",
    text: "var(--primary)",
    label: "Admin",
    Icon: Shield,
  },
  superadmin: {
    bg: "light-dark(#FEF3C7, color-mix(in srgb, #F59E0B 12%, transparent))",
    text: "light-dark(#B45309, #FBBF24)",
    label: "Superadmin",
    Icon: ShieldCheck,
  },
};

type ConfirmKind = "ban" | "unban" | "delete";

interface ConfirmState {
  kind: ConfirmKind;
  user: Doc<"users">;
}

export default function UsersPage() {
  const { user: clerkUser } = useUser();
  const users = useQuery(api.users.listAll);
  const setRole = useAction(api.users.setRole);
  const setBanned = useAction(api.users.setBanned);
  const deleteUser = useAction(api.users.deleteUser);

  const [filter, setFilter] = useState<"all" | Role>("all");
  const [pendingId, setPendingId] = useState<Id<"users"> | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const callerEmail =
    clerkUser?.primaryEmailAddress?.emailAddress?.toLowerCase() ?? null;
  const canMutate = isDirectorEmail(callerEmail);

  const filtered = useMemo(() => {
    if (!users) return users;
    if (filter === "all") return users;
    return users.filter((u) => u.role === filter);
  }, [users, filter]);

  const counts = useMemo(() => {
    if (!users) return { all: 0, student: 0, admin: 0, superadmin: 0 };
    return {
      all: users.length,
      student: users.filter((u) => u.role === "student").length,
      admin: users.filter((u) => u.role === "admin").length,
      superadmin: users.filter((u) => u.role === "superadmin").length,
    };
  }, [users]);

  async function handleSetRole(target: Doc<"users">, nextRole: Role) {
    if (target.role === nextRole) return;
    setPendingId(target._id);
    try {
      await setRole({ userId: target._id, role: nextRole });
      toast.success(
        `${target.email} → ${ROLE_BADGE[nextRole].label.toLowerCase()}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update role");
    } finally {
      setPendingId(null);
    }
  }

  async function runConfirm() {
    if (!confirm) return;
    const { kind, user } = confirm;
    setConfirmBusy(true);
    try {
      if (kind === "ban") {
        await setBanned({ userId: user._id, banned: true });
        toast.success(`${user.email} banned`);
      } else if (kind === "unban") {
        await setBanned({ userId: user._id, banned: false });
        toast.success(`${user.email} unbanned`);
      } else if (kind === "delete") {
        await deleteUser({ userId: user._id });
        toast.success(`${user.email} deleted`);
      }
      setConfirm(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to ${kind}`);
    } finally {
      setConfirmBusy(false);
    }
  }

  const confirmCopy: Record<
    ConfirmKind,
    { title: (email: string) => string; body: string; cta: string }
  > = {
    ban: {
      title: (e) => `Ban ${e}?`,
      body:
        "They'll be locked out of Clerk and can't sign in or use the platform until you unban them. Existing sessions will be revoked immediately.",
      cta: "Ban user",
    },
    unban: {
      title: (e) => `Unban ${e}?`,
      body:
        "They'll regain the ability to sign in. Their previous role and any conversation history are preserved.",
      cta: "Unban user",
    },
    delete: {
      title: (e) => `Delete ${e}?`,
      body:
        "This permanently removes the user from both Clerk and Convex. Their conversation history and feedback remain attached to the (now anonymous) session ID. This cannot be undone.",
      cta: "Delete user",
    },
  };

  return (
    <div className="min-h-screen bg-secondary">
      <AdminHeader
        title="Users"
        subtitle="Manage roles, bans, and accounts for everyone signed in to the platform"
      />

      <div className="flex flex-col gap-5 p-8">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", `All (${counts.all})`],
              ["admin", `Admins (${counts.admin})`],
              ["student", `Students (${counts.student})`],
              ...(counts.superadmin > 0
                ? ([["superadmin", `Superadmins (${counts.superadmin})`]] as const)
                : []),
            ] as Array<[typeof filter, string]>
          ).map(([val, label]) => {
            const active = filter === val;
            return (
              <button
                key={val}
                onClick={() => setFilter(val)}
                className={cn(
                  "rounded-full border px-3.5 py-1 text-[13px] transition-colors",
                  active
                    ? "border-primary bg-primary/15 font-semibold text-primary"
                    : "border-border bg-transparent text-muted-foreground hover:border-primary/25"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="scroll-shadow-x rounded-xl border border-border bg-card">
          {users === undefined ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : filtered && filtered.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">
              No users in this filter yet.
            </p>
          ) : (
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr className="bg-muted/60">
                  {["User", "Email", "Role", "Last seen", "Actions"].map(
                    (h) => (
                      <th
                        key={h}
                        className="border-b border-border px-3.5 py-2.5 text-left text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground"
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered?.map((u, i) => {
                  const badge = ROLE_BADGE[u.role];
                  const Icon = badge.Icon;
                  const isSelf = u.clerkId === clerkUser?.id;
                  const isPending = pendingId === u._id;
                  const isProtected = u.role === "superadmin" || isSelf;
                  return (
                    <tr
                      key={u._id}
                      className={cn(
                        "transition-colors hover:bg-muted/50",
                        i < (filtered?.length ?? 0) - 1 &&
                          "border-b border-border/40",
                        u.banned && "opacity-60"
                      )}
                    >
                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                            <UserIcon size={14} />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-medium text-foreground">
                              {u.name || u.email.split("@")[0]}
                              {isSelf && (
                                <span className="ml-1.5 text-[10px] font-bold text-primary">
                                  (you)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[12px] text-muted-foreground">
                        {u.email}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                            style={{ background: badge.bg, color: badge.text }}
                          >
                            <Icon size={11} />
                            {badge.label}
                          </span>
                          {u.banned && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-400">
                              <Ban size={10} />
                              Banned
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        className="px-3.5 py-3 text-[13px] text-muted-foreground"
                        title={new Date(u.updatedAt).toLocaleString()}
                      >
                        {formatDistanceToNow(u.updatedAt, { addSuffix: true })}
                      </td>
                      <td className="px-3.5 py-3">
                        {!canMutate ? (
                          <span className="text-[12px] text-muted-foreground">
                            Director only
                          </span>
                        ) : isProtected ? (
                          <span className="text-[12px] text-muted-foreground">
                            —
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={u.role}
                              onChange={(e) =>
                                handleSetRole(u, e.target.value as Role)
                              }
                              disabled={isPending}
                              className="cursor-pointer rounded-md border border-border bg-card px-2 py-1 text-[12px] font-semibold text-foreground outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <option value="student">Student</option>
                              <option value="admin">Admin</option>
                            </select>
                            {u.banned ? (
                              <button
                                onClick={() =>
                                  setConfirm({ kind: "unban", user: u })
                                }
                                className="flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[12px] font-semibold text-foreground hover:border-primary"
                                title="Unban user"
                              >
                                <Undo2 size={12} />
                                Unban
                              </button>
                            ) : (
                              <button
                                onClick={() =>
                                  setConfirm({ kind: "ban", user: u })
                                }
                                className="flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[12px] font-semibold text-amber-700 hover:border-amber-400 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400 dark:hover:border-amber-400"
                                title="Ban user"
                              >
                                <Ban size={12} />
                                Ban
                              </button>
                            )}
                            <button
                              onClick={() =>
                                setConfirm({ kind: "delete", user: u })
                              }
                              className="flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[12px] font-semibold text-red-600 hover:border-red-400 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400 dark:hover:border-red-400"
                              title="Delete user"
                            >
                              <Trash2 size={12} />
                            </button>
                            {isPending && (
                              <Loader2
                                size={14}
                                className="animate-spin text-muted-foreground"
                              />
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-[13px] leading-relaxed text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
          {canMutate ? (
            <>
              Role changes apply to <strong>both Clerk and Convex</strong>{" "}
              immediately. <strong>Banning</strong> revokes active sessions and
              blocks future sign-ins; <strong>deleting</strong> permanently
              removes the account from both systems and is not reversible.
              Brand-new staff who haven&apos;t signed in yet won&apos;t appear
              here until they log in for the first time.
            </>
          ) : (
            <>
              Role and account management are restricted to the project
              director. Reach out to the director if a teammate needs admin
              access or if an account needs to be banned or removed.
            </>
          )}
        </div>
      </div>

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open && !confirmBusy) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          {confirm && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {confirmCopy[confirm.kind].title(confirm.user.email)}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {confirmCopy[confirm.kind].body}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={confirmBusy}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    runConfirm();
                  }}
                  disabled={confirmBusy}
                  className={cn(
                    confirm.kind === "delete" &&
                      "bg-red-600 text-white hover:bg-red-700",
                    confirm.kind === "ban" &&
                      "bg-amber-600 text-white hover:bg-amber-700"
                  )}
                >
                  {confirmBusy && (
                    <Loader2 size={14} className="mr-1.5 animate-spin" />
                  )}
                  {confirmCopy[confirm.kind].cta}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
