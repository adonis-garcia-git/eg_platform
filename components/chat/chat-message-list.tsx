"use client";

import type { UIMessage } from "ai";
import { ChatMessage } from "@/components/chat/chat-message";
import { ThinkingIndicator } from "@/components/chat/thinking-indicator";

interface ChatMessageListProps {
  messages: UIMessage[];
  status: string;
  onSuggestionClick?: (suggestion: string) => void;
}

export function ChatMessageList({
  messages,
  status,
  onSuggestionClick,
}: ChatMessageListProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      {messages.map((message) => (
        <ChatMessage
          key={message.id}
          message={message}
          onSuggestionClick={onSuggestionClick}
        />
      ))}
      {status === "submitted" && <ThinkingIndicator />}
    </div>
  );
}
