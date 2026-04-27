"use client";

import { useRef, useEffect, useCallback, useMemo, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useChatContext } from "@/components/chat/chat-provider";
import { ChatInput } from "@/components/chat/chat-input";
import { ChatMessageList } from "@/components/chat/chat-message-list";
import { ChatEmptyState } from "@/components/chat/chat-empty-state";
import { ChatSkeleton } from "@/components/chat/chat-skeleton";
import { AlertTriangle } from "lucide-react";
import type { UIMessage } from "ai";
import type { Id } from "@/convex/_generated/dataModel";

export function ChatInterface() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { sessionId, courseId, courseLoading, conversationId, setConversationId } =
    useChatContext();
  const createConversation = useMutation(api.conversations.create);
  const [inputValue, setInputValue] = useState("");
  const [rateLimitMessage, setRateLimitMessage] = useState<string | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  // Load existing messages when viewing a conversation
  const existingMessages = useQuery(
    api.messages.list,
    conversationId ? { conversationId } : "skip"
  );

  const { messages, setMessages, sendMessage, status } = useChat({
    id: conversationId ?? undefined,
    onError: (error) => {
      // Handle rate limit errors
      if (error.message?.includes("429") || error.message?.includes("daily question limit")) {
        setRateLimitMessage(
          "You've reached the daily question limit (50 questions per day). Please try again tomorrow!"
        );
      }
    },
  });

  // Sync existing messages from Convex into useChat when they load
  useEffect(() => {
    if (existingMessages && !historyLoaded) {
      const uiMessages: UIMessage[] = existingMessages.map(
        (msg: { _id: string; role: "user" | "assistant"; content: string }) => ({
          id: msg._id,
          role: msg.role,
          parts: [{ type: "text" as const, text: msg.content }],
        })
      );
      setMessages(uiMessages);
      setHistoryLoaded(true);
    }
  }, [existingMessages, historyLoaded, setMessages]);

  // Reset historyLoaded when conversation changes
  useEffect(() => {
    setHistoryLoaded(false);
  }, [conversationId]);

  // After a stream finishes, force a re-sync from Convex so AI SDK's
  // client-generated message IDs get replaced with real Convex doc _ids.
  // Without this, feedback buttons can't find the message in Convex.
  useEffect(() => {
    if (status === "ready" && conversationId) {
      setHistoryLoaded(false);
    }
  }, [status, conversationId]);

  // Set of Convex-persisted message IDs — used to gate FeedbackButtons.
  const persistedIds = useMemo(() => {
    const ids = new Set<string>();
    if (existingMessages) {
      for (const msg of existingMessages) ids.add(msg._id);
    }
    return ids;
  }, [existingMessages]);

  // Auto-scroll on new messages
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, status]);

  const doSend = useCallback(
    async (text: string) => {
      if (!courseId || !text.trim()) return;

      // Clear rate limit message on new attempt
      setRateLimitMessage(null);

      let convId: Id<"conversations"> = conversationId!;

      // Create conversation if this is the first message
      if (!conversationId) {
        convId = await createConversation({
          courseId,
          sessionId,
        });
        // Push URL before send for UX
        window.history.pushState(null, "", `/chat/${convId}`);
      }

      setInputValue("");
      await sendMessage(
        { text },
        { body: { courseId, conversationId: convId, sessionId } }
      );

      // Set conversationId AFTER sendMessage to avoid remount race condition
      if (!conversationId) {
        setConversationId(convId);
      }
    },
    [
      courseId,
      conversationId,
      sessionId,
      createConversation,
      setConversationId,
      sendMessage,
    ]
  );

  const handleSuggestionClick = useCallback(
    (suggestion: string) => {
      doSend(suggestion);
    },
    [doSend]
  );

  const onSubmit = useCallback(() => {
    doSend(inputValue);
  }, [doSend, inputValue]);

  const isLoadingHistory = conversationId !== null && existingMessages === undefined;
  const isEmpty = messages.length === 0;
  const noCourse = !courseLoading && !courseId;

  return (
    <div className="flex h-full flex-col">
      {noCourse && (
        <div className="mx-4 mt-2 flex items-center gap-2 rounded-lg border border-yellow-500/50 bg-yellow-500/10 px-4 py-3 text-sm text-yellow-700 dark:text-yellow-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          No active course found. Chat is disabled until an admin activates a course.
        </div>
      )}
      {rateLimitMessage && (
        <div className="mx-4 mt-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {rateLimitMessage}
        </div>
      )}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto"
        role="log"
        aria-live="polite"
      >
        {isLoadingHistory ? (
          <ChatSkeleton />
        ) : isEmpty ? (
          <ChatEmptyState onSuggestionClick={handleSuggestionClick} />
        ) : (
          <ChatMessageList
            messages={messages}
            status={status}
            onSuggestionClick={handleSuggestionClick}
            persistedIds={persistedIds}
          />
        )}
      </div>
      <ChatInput
        value={inputValue}
        onChange={setInputValue}
        onSubmit={onSubmit}
        isLoading={status === "submitted" || status === "streaming"}
        disabled={noCourse}
      />
    </div>
  );
}
