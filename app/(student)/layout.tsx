"use client";

import { useState } from "react";
import { ChatProvider } from "@/components/chat/chat-provider";
import {
  DesktopSidebar,
  DesktopSidebarToggle,
  MobileSidebar,
  MobileSidebarTrigger,
} from "@/components/chat/conversation-sidebar";

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <ChatProvider>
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
          </header>
          <main className="flex-1 overflow-hidden">{children}</main>
        </div>
        <MobileSidebar
          isOpen={mobileOpen}
          onOpenChange={setMobileOpen}
        />
      </div>
    </ChatProvider>
  );
}
