"use client";

import type { UIMessage } from "ai";
import { ChatMessage } from "@/components/chat/chat-message";
import { ThinkingIndicator } from "@/components/chat/thinking-indicator";

interface ChatMessageListProps {
  messages: UIMessage[];
  status: string;
  onSuggestionClick?: (suggestion: string) => void;
  persistedIds?: Set<string>;
  pendingUserText?: string | null;
  isThinking?: boolean;
}

export function ChatMessageList({
  messages,
  status,
  onSuggestionClick,
  persistedIds,
  pendingUserText,
  isThinking,
}: ChatMessageListProps) {
  // Show thinking indicator from send-time through stream-start, so there's
  // no silent gap between the user's bubble appearing and the response.
  const showThinking = isThinking || status === "submitted";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6">
      {messages.map((message) => (
        <ChatMessage
          key={message.id}
          message={message}
          onSuggestionClick={onSuggestionClick}
          isPersisted={persistedIds?.has(message.id) ?? false}
        />
      ))}
      {pendingUserText && <PendingUserBubble text={pendingUserText} />}
      {showThinking && <ThinkingIndicator />}
    </div>
  );
}

function PendingUserBubble({ text }: { text: string }) {
  return (
    <div className="flex w-full justify-end">
      <div className="w-fit max-w-[80%] rounded-[12px_12px_4px_12px] bg-primary px-4 py-2.5 text-[15px] leading-relaxed text-primary-foreground">
        <p className="whitespace-pre-wrap break-words">{text}</p>
      </div>
    </div>
  );
}
