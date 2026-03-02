"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useChatContext } from "@/components/chat/chat-provider";
import { ChatInput } from "@/components/chat/chat-input";
import { ChatMessageList } from "@/components/chat/chat-message-list";
import { ChatEmptyState } from "@/components/chat/chat-empty-state";
import type { UIMessage } from "ai";

export function ChatInterface() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { sessionId, courseId, conversationId, setConversationId } =
    useChatContext();
  const createConversation = useMutation(api.conversations.create);
  const [inputValue, setInputValue] = useState("");

  // Load existing messages when viewing a conversation
  const existingMessages = useQuery(
    api.messages.list,
    conversationId ? { conversationId } : "skip"
  );

  const initialMessages: UIMessage[] | undefined = existingMessages?.map(
    (msg) => ({
      id: msg._id,
      role: msg.role,
      parts: [{ type: "text" as const, text: msg.content }],
    })
  );

  const { messages, sendMessage, status } = useChat({
    id: conversationId ?? undefined,
    messages: initialMessages,
  });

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

      let convId = conversationId;

      // Create conversation if this is the first message
      if (!convId) {
        convId = await createConversation({
          courseId,
          sessionId,
        });
        setConversationId(convId);
        window.history.pushState(null, "", `/chat/${convId}`);
      }

      setInputValue("");
      await sendMessage(
        { text },
        { body: { courseId, conversationId: convId, sessionId } }
      );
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

  const isEmpty = messages.length === 0;

  return (
    <div key={conversationId ?? "new"} className="flex h-full flex-col">
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto"
        role="log"
        aria-live="polite"
      >
        {isEmpty ? (
          <ChatEmptyState onSuggestionClick={handleSuggestionClick} />
        ) : (
          <ChatMessageList messages={messages} status={status} />
        )}
      </div>
      <ChatInput
        value={inputValue}
        onChange={setInputValue}
        onSubmit={onSubmit}
        isLoading={status === "submitted" || status === "streaming"}
      />
    </div>
  );
}
