"use client";

import { Bot, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatMarkdown } from "@/components/chat/chat-markdown";
import { FeedbackButtons } from "@/components/chat/feedback-buttons";
import { useChatContext } from "@/components/chat/chat-provider";
import type { UIMessage } from "ai";
import type { Id } from "@/convex/_generated/dataModel";

function getTextContent(message: UIMessage): string {
  return message.parts
    .filter((part): part is Extract<typeof part, { type: "text" }> => part.type === "text")
    .map((part) => part.text)
    .join("");
}

const FOLLOW_UP_REGEX = /\nFOLLOW_UP_SUGGESTIONS:\s*(.+)$/;

function parseSuggestions(text: string): {
  cleanedContent: string;
  suggestions: string[];
} {
  const match = text.match(FOLLOW_UP_REGEX);
  if (!match) return { cleanedContent: text, suggestions: [] };

  const cleanedContent = text.replace(FOLLOW_UP_REGEX, "").trimEnd();
  const suggestions = match[1]
    .split("|")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return { cleanedContent, suggestions };
}

interface ChatMessageProps {
  message: UIMessage;
  onSuggestionClick?: (suggestion: string) => void;
}

export function ChatMessage({ message, onSuggestionClick }: ChatMessageProps) {
  const content = getTextContent(message);
  const { conversationId } = useChatContext();

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="flex min-w-0 items-start gap-3 max-w-[70%]">
          <div className="rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-primary-foreground">
            <p className="text-sm whitespace-pre-wrap">{content}</p>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
            <User className="h-4 w-4" />
          </div>
        </div>
      </div>
    );
  }

  // Check if this message has a valid Convex ID (persisted, not streaming).
  // Streaming ids from the AI SDK don't match Convex's 32-char lowercase
  // format; passing one to a Convex query throws and trips the error boundary.
  const isPersistedMessage =
    conversationId && message.id && /^[a-z0-9]{32}$/.test(message.id);

  const { cleanedContent, suggestions } = parseSuggestions(content);

  return (
    <div className="flex min-w-0 items-start gap-3 max-w-[80%]">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Bot className="h-4 w-4" />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="min-w-0 rounded-2xl rounded-tl-sm bg-secondary px-4 py-3">
          <ChatMarkdown className="[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-xs">
            {cleanedContent}
          </ChatMarkdown>
        </div>
        {suggestions.length > 0 && onSuggestionClick && (
          <div className="flex flex-wrap gap-2 pt-1">
            {suggestions.map((suggestion) => (
              <Button
                key={suggestion}
                variant="outline"
                size="sm"
                className="h-auto rounded-full px-3 py-1 text-xs"
                onClick={() => onSuggestionClick(suggestion)}
              >
                {suggestion}
              </Button>
            ))}
          </div>
        )}
        {isPersistedMessage && (
          <FeedbackButtons
            messageId={message.id as Id<"messages">}
            conversationId={conversationId}
          />
        )}
      </div>
    </div>
  );
}
