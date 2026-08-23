"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Loader2, Rocket } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PurpleSidebar } from "@/components/layout/purple-sidebar";
import { TopBar } from "@/components/layout/top-bar";
import { ErrorBoundary } from "@/components/error-boundary";

// The middleware bounces non-superadmins off superadmin-only pages (e.g.
// /admin/settings) to /admin/dashboard?unauthorized=true. Explain the
// redirect instead of leaving the admin on the dashboard wondering why
// their click went nowhere.
function UnauthorizedToast() {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (searchParams.get("unauthorized") === "true") {
      toast.error(
        "That page is restricted to superadmins. You've been redirected to the dashboard."
      );
      router.replace("/admin/dashboard", { scroll: false });
    }
  }, [searchParams, router]);

  return null;
}

function InitializePlatformGate() {
  const ensureDefaultCourse = useMutation(api.courses.ensureDefaultCourse);
  const [busy, setBusy] = useState(false);

  async function handleInit() {
    setBusy(true);
    try {
      const result = await ensureDefaultCourse({});
      if (result.status === "created") {
        toast.success("Course created — you can start uploading documents.");
      } else {
        toast.info("A course already exists.");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to initialize course"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <Rocket className="text-primary size-10" />
      <h2 className="text-2xl font-semibold">Initialize the platform</h2>
      <p className="text-muted-foreground max-w-md text-sm">
        No active course exists yet. Create the default course to unlock
        document uploads, settings, and the student chat experience. You can
        rename it later in Settings.
      </p>
      <Button onClick={handleInit} disabled={busy} size="lg">
        {busy ? <Loader2 className="animate-spin" /> : <Rocket />}
        {busy ? "Creating course…" : "Initialize platform"}
      </Button>
    </div>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Hard-loading an /admin URL races the Clerk→Convex token handshake:
  // admin queries mounted before auth settles throw Unauthenticated with
  // no boundary above them. Hold the skeleton until Convex auth is ready,
  // and keep an ErrorBoundary as the backstop.
  const { isLoading: authLoading } = useConvexAuth();
  const course = useQuery(api.courses.getActive);

  const mainContent =
    authLoading || course === undefined ? (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    ) : course === null ? (
      <InitializePlatformGate />
    ) : (
      <ErrorBoundary>{children}</ErrorBoundary>
    );

  return (
    <div className="flex h-screen overflow-hidden">
      <Suspense fallback={null}>
        <UnauthorizedToast />
      </Suspense>
      <PurpleSidebar mode="admin" />
      <main id="main-content" className="flex flex-1 flex-col overflow-hidden">
        <TopBar />
        <div className="flex-1 overflow-y-auto">{mainContent}</div>
      </main>
    </div>
  );
}
