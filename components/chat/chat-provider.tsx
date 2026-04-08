"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { getSessionId } from "@/lib/session";
import type { Id } from "@/convex/_generated/dataModel";

interface ChatContextValue {
  sessionId: string;
  courseId: Id<"courses"> | null;
  courseLoading: boolean;
  conversationId: Id<"conversations"> | null;
  setConversationId: (id: Id<"conversations">) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function useChatContext() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChatContext must be used within ChatProvider");
  return ctx;
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const params = useParams<{ id?: string }>();
  const [sessionId, setSessionId] = useState("");
  const [conversationId, setConversationId] =
    useState<Id<"conversations"> | null>(null);

  const activeCourse = useQuery(api.courses.getActive);
  const courseLoading = activeCourse === undefined;
  const courseId = activeCourse?._id ?? null;

  // Sync conversationId from URL params
  useEffect(() => {
    const urlId = params?.id as Id<"conversations"> | undefined;
    setConversationId(urlId ?? null);
  }, [params?.id]);

  useEffect(() => {
    setSessionId(getSessionId());
  }, []);

  const value = useMemo(
    () => ({ sessionId, courseId, courseLoading, conversationId, setConversationId }),
    [sessionId, courseId, courseLoading, conversationId]
  );

  if (!sessionId) return null;

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}
