"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { Menu, Pencil, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { SidebarContent } from "@/components/layout/purple-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn, sanitizeChatTitle } from "@/lib/utils";

const ADMIN_PAGE_LABELS: Record<string, string> = {
  "/admin/dashboard": "Dashboard",
  "/admin/documents": "Documents",
  "/admin/review": "Query review",
  "/admin/questions": "Questions",
  "/admin/playground": "Playground",
  "/admin/eval": "Evaluation",
  "/admin/weak-spots": "Weak spots",
  "/admin/health": "System health",
  "/admin/setup": "Setup",
  "/admin/users": "Users",
  "/admin/settings": "Settings",
};

function EditableChatTitle({ id }: { id: string }) {
  const convId = id as Id<"conversations">;
  const conv = useQuery(api.conversations.get, { id: convId });
  const updateTitle = useMutation(api.conversations.updateTitle);

  const persistedTitle = sanitizeChatTitle(conv?.title);
  const displayTitle = persistedTitle || "New conversation";

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(persistedTitle);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setDraft(persistedTitle);
  }, [persistedTitle, editing]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const canEdit = conv !== undefined && conv !== null;

  async function commit() {
    const next = sanitizeChatTitle(draft);
    setEditing(false);
    if (!next || next === persistedTitle) {
      setDraft(persistedTitle);
      return;
    }
    try {
      await updateTitle({ id: convId, title: next });
    } catch {
      setDraft(persistedTitle);
    }
  }

  function cancel() {
    setDraft(persistedTitle);
    setEditing(false);
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          }
        }}
        maxLength={120}
        className="w-full max-w-md rounded-md border border-white/30 bg-white/10 px-2 py-1 text-sm font-medium text-white placeholder:text-white/50 outline-none focus-visible:border-white/60 focus-visible:bg-white/15"
      />
    );
  }

  return (
    <button
      type="button"
      disabled={!canEdit}
      onClick={() => canEdit && setEditing(true)}
      className={cn(
        "group flex min-w-0 max-w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm font-medium text-white",
        canEdit && "hover:bg-white/10"
      )}
      title={canEdit ? "Rename conversation" : undefined}
    >
      <span className="truncate">{displayTitle}</span>
      {canEdit && (
        <Pencil className="size-3.5 shrink-0 text-white/60 opacity-0 transition-opacity group-hover:opacity-100" />
      )}
    </button>
  );
}

function getAdminLabel(pathname: string): string {
  if (ADMIN_PAGE_LABELS[pathname]) return ADMIN_PAGE_LABELS[pathname];
  for (const [prefix, label] of Object.entries(ADMIN_PAGE_LABELS)) {
    if (pathname.startsWith(prefix + "/")) return label;
  }
  return "Admin";
}

/** Hamburger (below lg) opening the purple sidebar as a left sheet. */
function MobileNav({ mode }: { mode: "student" | "admin" }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the drawer whenever navigation happens.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open navigation"
        className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10 lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="w-[260px] gap-0 border-none bg-sidebar p-0 sm:max-w-[260px]"
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SidebarContent mode={mode} />
      </SheetContent>
    </Sheet>
  );
}

export function TopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const course = useQuery(api.courses.getActive);

  // Admin pages get a breadcrumb (the page's h1 lives in the white band
  // below — the top bar keeps location context only).
  let leftLabel: React.ReactNode = null;
  if (isAdmin) {
    leftLabel = (
      <span className="flex min-w-0 items-center gap-1.5 text-sm text-white">
        <span className="shrink-0 text-white/60">Admin</span>
        <span className="shrink-0 text-white/40">/</span>
        <span className="truncate font-medium">{getAdminLabel(pathname)}</span>
      </span>
    );
  } else if (pathname.startsWith("/chat/")) {
    const id = pathname.split("/chat/")[1];
    leftLabel = id ? <EditableChatTitle id={id} /> : null;
  } else if (pathname === "/me") {
    leftLabel = (
      <span className="truncate text-sm font-medium text-white">
        My progress
      </span>
    );
  }

  const cta = !isAdmin ? (
    <Button
      size="sm"
      onClick={() => router.push("/")}
      className="border border-white/25 bg-white/10 text-white hover:bg-white/20"
    >
      <Plus className="size-4" />
      New chat
    </Button>
  ) : null;

  const courseBadge = course
    ? `${course.code}${course.semester ? ` · ${course.semester}` : ""}`
    : null;

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b border-white/10 bg-sidebar px-4 sm:gap-4 sm:px-6">
      <MobileNav mode={isAdmin ? "admin" : "student"} />
      <div className="min-w-0 flex-1">{leftLabel}</div>
      {courseBadge && (
        <span className="hidden rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white sm:inline-block">
          {courseBadge}
        </span>
      )}
      <ThemeToggle className="text-white hover:bg-white/10 hover:text-white" />
      {cta}
    </header>
  );
}
