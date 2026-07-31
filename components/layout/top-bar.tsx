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
import { cn, sanitizeChatTitle } from "@/lib/utils";

const ADMIN_PAGE_LABELS: Record<string, string> = {
  "/admin/dashboard": "Dashboard",
  "/admin/documents": "Documents",
  "/admin/review": "Query Review",
  "/admin/playground": "Playground",
  "/admin/health": "System Health",
  "/admin/setup": "Setup",
  "/admin/users": "Users",
  "/admin/settings": "Settings",
};

const COURSE_BADGE = "EG 1004 · Spring 2026";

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

  let leftLabel: React.ReactNode = "New conversation";
  if (isAdmin) {
    leftLabel = (
      <span className="truncate text-sm font-medium text-white">
        {getAdminLabel(pathname)}
      </span>
    );
  } else if (pathname.startsWith("/chat/")) {
    const id = pathname.split("/chat/")[1];
    leftLabel = id ? (
      <EditableChatTitle id={id} />
    ) : (
      <span className="truncate text-sm font-medium text-white">New conversation</span>
    );
  } else {
    leftLabel = (
      <span className="truncate text-sm font-medium text-white">New conversation</span>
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

  return (
    <header
      className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b border-white/10 px-4 sm:gap-4 sm:px-6"
      style={{ backgroundColor: "#57068C" }}
    >
      <MobileNav mode={isAdmin ? "admin" : "student"} />
      <div className="min-w-0 flex-1">{leftLabel}</div>
      <span className="hidden rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white sm:inline-block">
        {COURSE_BADGE}
      </span>
      {cta}
    </header>
  );
}
