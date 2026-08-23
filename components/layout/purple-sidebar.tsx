"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import { useUser, SignOutButton, SignedIn, SignedOut } from "@clerk/nextjs";
import {
  Activity,
  BarChart3,
  CheckSquare,
  FileText,
  FlaskConical,
  Lock,
  LogOut,
  MessageCircleQuestion,
  Plus,
  Settings,
  Sparkles,
  Star,
  Target,
  TrendingDown,
  User as UserIcon,
  Users as UsersIcon,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { api } from "@/convex/_generated/api";
import { useChatContext } from "@/components/chat/chat-provider";
import { cn, sanitizeChatTitle } from "@/lib/utils";
import { isDirectorEmail } from "@/lib/access";
import { useResizablePanel, ResizeHandle } from "@/components/ui/resizable-panel";

type SidebarMode = "student" | "admin";

type AdminNavItem = {
  href: string;
  label: string;
  icon: typeof BarChart3;
  superadminOnly?: boolean;
};

const ADMIN_NAV: AdminNavItem[] = [
  { href: "/admin/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/admin/documents", label: "Documents", icon: FileText },
  { href: "/admin/review", label: "Query review", icon: Star },
  { href: "/admin/questions", label: "Questions", icon: MessageCircleQuestion },
  { href: "/admin/playground", label: "Playground", icon: FlaskConical },
  { href: "/admin/eval", label: "Evaluation", icon: Target },
  { href: "/admin/weak-spots", label: "Weak spots", icon: TrendingDown },
  { href: "/admin/health", label: "System health", icon: Activity },
  { href: "/admin/setup", label: "Setup", icon: CheckSquare },
  { href: "/admin/users", label: "Users", icon: UsersIcon },
  { href: "/admin/settings", label: "Settings", icon: Settings, superadminOnly: true },
];

function RoleToggle({ mode }: { mode: SidebarMode }) {
  const router = useRouter();
  const { user } = useUser();
  const role = (user?.publicMetadata?.role as string | undefined) ?? "student";
  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    null;
  const isAdmin =
    role === "admin" || role === "superadmin" || isDirectorEmail(email);
  const adminLocked = !isAdmin;

  return (
    <div className="px-3 pt-3 pb-1">
      <div className="flex gap-0.5 rounded-lg bg-black/20 p-0.5">
        <button
          onClick={() => router.push("/")}
          className={cn(
            "flex flex-1 items-center justify-center rounded-md py-1 text-xs font-semibold transition-colors",
            mode === "student"
              ? "bg-white/20 text-white"
              : "text-sidebar-muted hover:bg-white/10"
          )}
        >
          Student
        </button>
        <button
          onClick={() => {
            if (adminLocked) return;
            router.push("/admin/dashboard");
          }}
          disabled={adminLocked}
          title={adminLocked ? "Admin access restricted to faculty/staff" : ""}
          className={cn(
            "flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-xs font-semibold transition-colors",
            mode === "admin" && !adminLocked
              ? "bg-white/20 text-white"
              : cn(
                  "text-sidebar-muted",
                  adminLocked ? "cursor-not-allowed opacity-30" : "hover:bg-white/10"
                )
          )}
        >
          Admin
          {adminLocked && <Lock className="h-2.5 w-2.5" />}
        </button>
      </div>
      {!isAdmin && (
        <div className="mt-1 text-center text-[10px] text-white/30">
          Admin restricted to faculty
        </div>
      )}
    </div>
  );
}

function AdminNav() {
  const pathname = usePathname();
  const { user } = useUser();
  const role = (user?.publicMetadata?.role as string | undefined) ?? "student";
  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    null;
  const isSuperadmin = role === "superadmin" || isDirectorEmail(email);
  const visibleNav = ADMIN_NAV.filter(
    (item) => !item.superadminOnly || isSuperadmin
  );

  return (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-2">
      {visibleNav.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
              active
                ? "bg-white/15 font-semibold text-white"
                : "text-sidebar-muted hover:bg-white/[0.08]"
            )}
          >
            <Icon className="h-[17px] w-[17px] shrink-0" />
            <span className="truncate">{item.label}</span>
            {active && (
              <span className="ml-auto h-1.5 w-1.5 rounded-full bg-white" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function StudentHistory() {
  const router = useRouter();
  const pathname = usePathname();
  const { sessionId, setConversationId } = useChatContext();

  const conversations = useQuery(
    api.conversations.listBySession,
    sessionId ? { sessionId } : "skip"
  );

  const activeId = pathname.startsWith("/chat/")
    ? pathname.split("/chat/")[1]
    : null;

  // Reset conversation state alongside the route change. doSend uses
  // window.history.pushState to update the URL without remounting useChat,
  // which leaves Next.js's router unaware of the actual URL — so a plain
  // router.push("/") can be a no-op. Resetting the context state directly
  // guarantees the empty state renders.
  const handleNewChat = () => {
    setConversationId(null);
    if (typeof window !== "undefined" && window.location.pathname !== "/") {
      window.history.pushState(null, "", "/");
    }
    router.push("/");
  };

  return (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-2">
      <button
        onClick={handleNewChat}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.08] py-2 text-sm font-bold text-white transition-colors hover:bg-white/[0.14]"
      >
        <Plus className="h-3.5 w-3.5" />
        New chat
      </button>

      <Link
        href="/me"
        className={cn(
          "mt-1.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
          pathname === "/me"
            ? "bg-white/15 font-semibold text-white"
            : "text-sidebar-muted hover:bg-white/[0.08]"
        )}
      >
        <Sparkles className="h-[17px] w-[17px] shrink-0" />
        <span className="truncate">My progress</span>
      </Link>

      <div className="mt-3 mb-1 px-2.5 text-[10px] font-bold tracking-widest uppercase text-sidebar-muted">
        Recent
      </div>

      {conversations === undefined && (
        <div className="px-2.5 py-2 text-[11px] text-white/30">Loading…</div>
      )}
      {conversations?.length === 0 && (
        <div className="px-2.5 py-2 text-[11px] text-white/30">
          No conversations yet
        </div>
      )}
      {conversations?.map((conv) => {
        const active = conv._id === activeId;
        return (
          <button
            key={conv._id}
            onClick={() => router.push(`/chat/${conv._id}`)}
            className={cn(
              "w-full rounded-lg px-2.5 py-1.5 text-left transition-colors",
              active ? "bg-white/15" : "hover:bg-white/[0.08]"
            )}
          >
            <div
              className={cn(
                "truncate text-xs font-medium",
                active ? "text-white" : "text-sidebar-muted"
              )}
            >
              {sanitizeChatTitle(conv.title) || "New conversation"}
            </div>
            <div className="text-[10px] text-white/30">
              {formatDistanceToNow(conv.updatedAt, { addSuffix: true })}
            </div>
          </button>
        );
      })}
    </nav>
  );
}

function UserStrip() {
  const { user } = useUser();
  const name =
    user?.fullName ||
    user?.primaryEmailAddress?.emailAddress?.split("@")[0] ||
    "Student";
  const role = (user?.publicMetadata?.role as string | undefined) ?? "student";

  return (
    <div className="border-t border-white/[0.12] p-3">
      <div className="flex items-center gap-2 rounded-lg bg-black/20 px-2.5 py-1.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15">
          <UserIcon className="h-3.5 w-3.5 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-white">
            {name}
          </div>
          <div className="text-[11px] capitalize text-sidebar-muted">
            <SignedIn>{role}</SignedIn>
            <SignedOut>guest</SignedOut>
          </div>
        </div>
        <SignedIn>
          <SignOutButton>
            <button
              className="shrink-0 p-0.5 text-sidebar-muted opacity-70 transition-opacity hover:opacity-100"
              title="Sign out"
            >
              <LogOut className="h-[15px] w-[15px]" />
            </button>
          </SignOutButton>
        </SignedIn>
      </div>
    </div>
  );
}

/**
 * The sidebar's inner content — shared between the desktop aside and the
 * mobile navigation sheet opened from the top bar.
 */
export function SidebarContent({ mode }: { mode: SidebarMode }) {
  // Course identity comes from the active course row — the same object
  // the top-bar badge and admin subtitles read — never a hardcoded string.
  const course = useQuery(api.courses.getActive);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/[0.12] px-5 pt-5 pb-4">
        <Image
          src="/eg-logo.png"
          alt="NYU Tandon General Engineering"
          width={188}
          height={47}
          priority
          className="mb-2 block h-auto w-[188px]"
        />
        <div className="text-[11px] tracking-wide text-sidebar-muted">
          {course?.code ? `${course.code} · Course Assistant` : "Course Assistant"}
        </div>
      </div>

      <RoleToggle mode={mode} />

      {mode === "admin" ? <AdminNav /> : <StudentHistory />}

      <UserStrip />
    </div>
  );
}

export function PurpleSidebar({ mode }: { mode: SidebarMode }) {
  // Drag-resizable with a persisted width (desktop only). Default is a touch
  // wider than the old fixed 260px so the nav and logo breathe.
  const { width, dragging, onHandlePointerDown } = useResizablePanel({
    storageKey: "eg:left-sidebar-width",
    defaultWidth: 288,
    minWidth: 240,
    maxWidth: 420,
    side: "right",
  });

  return (
    <aside
      className="relative hidden h-screen shrink-0 bg-sidebar lg:block"
      style={{ width }}
    >
      <SidebarContent mode={mode} />
      <ResizeHandle
        side="right"
        dragging={dragging}
        onPointerDown={onHandlePointerDown}
        ariaLabel="Resize navigation sidebar"
      />
    </aside>
  );
}
