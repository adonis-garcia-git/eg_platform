"use client";

import { useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChatProvider } from "@/components/chat/chat-provider";
import { PurpleSidebar } from "@/components/layout/purple-sidebar";
import { TopBar } from "@/components/layout/top-bar";
import { ErrorBoundary } from "@/components/error-boundary";

function UnauthorizedToast() {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (searchParams.get("unauthorized") === "true") {
      toast.error(
        "The admin area is restricted to course staff. If you think you should have access, contact your instructor."
      );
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
  return (
    <ChatProvider>
      <Suspense fallback={null}>
        <UnauthorizedToast />
      </Suspense>
      <div className="flex h-screen overflow-hidden">
        <PurpleSidebar mode="student" />
        <main
          id="main-content"
          className="flex flex-1 flex-col overflow-hidden"
        >
          <TopBar />
          <div className="flex flex-1 flex-col overflow-hidden">
            <ErrorBoundary>{children}</ErrorBoundary>
          </div>
        </main>
      </div>
    </ChatProvider>
  );
}
