"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import {
  BarChart3,
  FileText,
  HelpCircle,
  Loader2,
  Menu,
  Rocket,
  Search,
  Settings,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { HealthIndicator } from "@/components/admin/health-indicator";

const navItems = [
  { href: "/admin/dashboard", label: "Overview", icon: BarChart3 },
  { href: "/admin/documents", label: "Documents", icon: FileText },
  { href: "/admin/test-retrieval", label: "Test retrieval", icon: Search },
  { href: "/admin/questions", label: "Questions", icon: HelpCircle },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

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
        No active course exists yet. Create the default EG 1003 course to
        unlock document uploads, settings, and the student chat experience.
        You can rename it later in Settings.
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
  const pathname = usePathname();
  const course = useQuery(api.courses.getActive);

  const mainContent =
    course === undefined ? (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    ) : course === null ? (
      <InitializePlatformGate />
    ) : (
      children
    );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 border-r border-border bg-sidebar p-4 lg:block">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-sidebar-foreground">
            Admin Dashboard
          </h2>
          <div className="flex items-center gap-1">
            <HealthIndicator />
            <ThemeToggle />
          </div>
        </div>
        <nav className="space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent",
                pathname === item.href && "bg-sidebar-accent font-medium"
              )}
            >
              <item.icon className="size-4" />
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>

      {/* Mobile header + sheet sidebar */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center gap-4 border-b border-border px-4 lg:hidden">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="size-5" />
                <span className="sr-only">Toggle menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 p-4">
              <SheetHeader>
                <SheetTitle>Admin Dashboard</SheetTitle>
              </SheetHeader>
              <nav className="mt-4 space-y-1">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent",
                      pathname === item.href && "bg-sidebar-accent font-medium"
                    )}
                  >
                    <item.icon className="size-4" />
                    {item.label}
                  </Link>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
          <h2 className="text-lg font-semibold">Admin Dashboard</h2>
          <div className="ml-auto flex items-center gap-1">
            <HealthIndicator />
            <ThemeToggle />
          </div>
        </header>

        <main id="main-content" className="flex-1 p-6">
          {mainContent}
        </main>
      </div>
    </div>
  );
}
