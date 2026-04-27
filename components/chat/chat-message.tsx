"use client";

import { Bot, User } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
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
  isPersisted?: boolean;
}

export function ChatMessage({
  message,
  onSuggestionClick,
  isPersisted = false,
}: ChatMessageProps) {
  const content = getTextContent(message);
  const { conversationId } = useChatContext();

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="flex items-start gap-3 max-w-[70%]">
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

  // Show feedback only when the message has been persisted to Convex —
  // determined by the parent matching message.id against the live list of
  // Convex doc _ids. AI SDK's client-generated IDs are not valid v.id().
  const isPersistedMessage = conversationId && isPersisted;

  const { cleanedContent, suggestions } = parseSuggestions(content);

  return (
    <div className="flex items-start gap-3 max-w-[80%]">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Bot className="h-4 w-4" />
      </div>
      <div className="flex flex-col gap-1">
        <div className="rounded-2xl rounded-tl-sm bg-secondary px-4 py-3">
          <div
            className={cn(
              "prose prose-sm dark:prose-invert max-w-none",
              "[&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_li]:my-0.5",
              "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs"
            )}
          >
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {cleanedContent}
            </ReactMarkdown>
          </div>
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
