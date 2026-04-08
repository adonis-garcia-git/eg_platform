"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { SignedIn, SignedOut, SignInButton, UserButton } from "@clerk/nextjs";
import { Settings } from "lucide-react";
import { toast } from "sonner";
import { ChatProvider } from "@/components/chat/chat-provider";
import {
  DesktopSidebar,
  DesktopSidebarToggle,
  MobileSidebar,
  MobileSidebarTrigger,
} from "@/components/chat/conversation-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { ErrorBoundary } from "@/components/error-boundary";

function UnauthorizedToast() {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (searchParams.get("unauthorized") === "true") {
      toast.error("Admin access required. Set your role in Clerk Dashboard → Users → Public metadata.");
      router.replace("/", { scroll: false });
    }
  }, [searchParams, router]);

  return null;
}

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <ChatProvider>
      <Suspense fallback={null}>
        <UnauthorizedToast />
      </Suspense>
      <div className="flex h-screen overflow-hidden">
        <DesktopSidebar
          isOpen={desktopOpen}
          onToggle={() => setDesktopOpen(!desktopOpen)}
        />
        <div className="flex flex-1 flex-col overflow-hidden">
          <header className="flex h-12 items-center gap-2 border-b px-3">
            <MobileSidebarTrigger onClick={() => setMobileOpen(true)} />
            {!desktopOpen && (
              <DesktopSidebarToggle
                onToggle={() => setDesktopOpen(true)}
              />
            )}
            <span className="text-sm font-semibold text-primary">EG Q&A</span>
            <div className="ml-auto flex items-center gap-2">
              <SignedIn>
                <Link href="/admin/dashboard" className="text-xs text-muted-foreground hover:text-primary">
                  <Settings className="h-4 w-4" />
                </Link>
                <UserButton />
              </SignedIn>
              <SignedOut>
                <SignInButton mode="modal" forceRedirectUrl="/admin/dashboard">
                  <button className="text-xs text-muted-foreground hover:text-primary">Admin</button>
                </SignInButton>
              </SignedOut>
              <ThemeToggle />
            </div>
          </header>
          <main id="main-content" className="flex-1 overflow-hidden">
            <ErrorBoundary>{children}</ErrorBoundary>
          </main>
        </div>
        <MobileSidebar
          isOpen={mobileOpen}
          onOpenChange={setMobileOpen}
        />
      </div>
    </ChatProvider>
  );
}
