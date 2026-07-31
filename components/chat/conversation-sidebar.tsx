"use client";

import { useRouter, usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useChatContext } from "@/components/chat/chat-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MessageSquarePlus, PanelLeftClose, PanelLeft, Menu } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

function ConversationList({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const { sessionId } = useChatContext();

  const conversations = useQuery(
    api.conversations.listBySession,
    sessionId ? { sessionId } : "skip"
  );

  const activeConversationId = pathname.startsWith("/chat/")
    ? pathname.split("/chat/")[1]
    : null;

  if (conversations === undefined) {
    return (
      <div className="flex flex-col gap-1 p-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-1 rounded-lg px-3 py-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 p-2">
      {conversations.map((conv) => {
        const isActive = conv._id === activeConversationId;
        return (
          <button
            key={conv._id}
            onClick={() => {
              router.push(`/chat/${conv._id}`);
              onNavigate?.();
            }}
            className={cn(
              "flex flex-col gap-0.5 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted",
              isActive && "bg-primary/10 text-primary"
            )}
          >
            <span className="truncate font-medium">
              {conv.title || "New conversation"}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatDistanceToNow(conv.updatedAt, { addSuffix: true })}
            </span>
          </button>
        );
      })}
      {conversations.length === 0 && (
        <p className="px-3 py-6 text-center text-sm text-muted-foreground">
          No conversations yet
        </p>
      )}
    </div>
  );
}

function NewChatButton() {
  const router = useRouter();
  const { setConversationId } = useChatContext();

  const handleNewChat = () => {
    setConversationId(null);
    if (typeof window !== "undefined" && window.location.pathname !== "/") {
      window.history.pushState(null, "", "/");
    }
    router.push("/");
  };

  return (
    <Button
      variant="outline"
      className="w-full justify-start gap-2"
      onClick={handleNewChat}
    >
      <MessageSquarePlus className="h-4 w-4" />
      New Chat
    </Button>
  );
}

export function DesktopSidebar({
  isOpen,
  onToggle,
}: {
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className={cn(
        "hidden lg:flex flex-col border-r bg-background transition-all duration-300",
        isOpen ? "w-[280px]" : "w-0"
      )}
    >
      {isOpen && (
        <>
          <div className="flex items-center justify-between p-3">
            <NewChatButton />
            <Button
              variant="ghost"
              size="icon"
              className="ml-2 shrink-0"
              onClick={onToggle}
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          </div>
          <ScrollArea className="flex-1">
            <ConversationList />
          </ScrollArea>
        </>
      )}
    </div>
  );
}

export function DesktopSidebarToggle({ onToggle }: { onToggle: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="hidden lg:inline-flex"
      onClick={onToggle}
    >
      <PanelLeft className="h-4 w-4" />
    </Button>
  );
}

export function MobileSidebar({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-[280px] p-0">
        <SheetHeader className="p-3">
          <SheetTitle>Conversations</SheetTitle>
        </SheetHeader>
        <div className="px-3 pb-3">
          <NewChatButton />
        </div>
        <ScrollArea className="flex-1">
          <ConversationList onNavigate={() => onOpenChange(false)} />
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

export function MobileSidebarTrigger({
  onClick,
}: {
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="lg:hidden"
      onClick={onClick}
    >
      <Menu className="h-4 w-4" />
    </Button>
  );
}
