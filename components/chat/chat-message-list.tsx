"use client";

import type { UIMessage } from "ai";
import { ChatMessage } from "@/components/chat/chat-message";
import { ThinkingIndicator } from "@/components/chat/thinking-indicator";

interface ChatMessageListProps {
  messages: UIMessage[];
  status: string;
  onSuggestionClick?: (suggestion: string) => void;
  persistedIds?: Set<string>;
}

export function ChatMessageList({
  messages,
  status,
  onSuggestionClick,
  persistedIds,
}: ChatMessageListProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      {messages.map((message) => (
        <ChatMessage
          key={message.id}
          message={message}
          onSuggestionClick={onSuggestionClick}
          isPersisted={persistedIds?.has(message.id) ?? false}
        />
      ))}
      {status === "submitted" && <ThinkingIndicator />}
    </div>
  );
}
