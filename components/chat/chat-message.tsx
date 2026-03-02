"use client";

import { Bot, User } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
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

interface ChatMessageProps {
  message: UIMessage;
}

export function ChatMessage({ message }: ChatMessageProps) {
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

  // Check if this message has a valid Convex ID (persisted, not streaming)
  const isPersistedMessage =
    conversationId && message.id && !message.id.startsWith("msg-");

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
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
          </div>
        </div>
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
