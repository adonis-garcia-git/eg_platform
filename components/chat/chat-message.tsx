"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EggbertLogo } from "@/components/ui/eggbert-logo";
import {
  SourceBadge,
  type SourceBadgeData,
} from "@/components/ui/source-badge";
import { FallbackMessage } from "@/components/chat/fallback-message";
import { FeedbackButtons } from "@/components/chat/feedback-buttons";
import { SourceDrawer } from "@/components/chat/source-drawer";
import { useChatContext } from "@/components/chat/chat-provider";
import type { UIMessage } from "ai";
import type { Id } from "@/convex/_generated/dataModel";

const FALLBACK_PREFIX = "i wasn't able to find";

interface SourcesPart {
  type: "data-sources";
  data: { sources: SourceBadgeData[] };
}

interface FollowupsPart {
  type: "data-followups";
  data: { suggestions: string[] };
}

function isSourcesPart(part: unknown): part is SourcesPart {
  return (
    typeof part === "object" &&
    part !== null &&
    (part as { type?: string }).type === "data-sources"
  );
}

function isFollowupsPart(part: unknown): part is FollowupsPart {
  return (
    typeof part === "object" &&
    part !== null &&
    (part as { type?: string }).type === "data-followups"
  );
}

function joinTextParts(message: UIMessage): string {
  return message.parts
    .filter(
      (part): part is Extract<typeof part, { type: "text" }> =>
        part.type === "text"
    )
    .map((part) => part.text)
    .join("");
}

function isFallback(message: UIMessage, text: string): boolean {
  if (text.trim().toLowerCase().startsWith(FALLBACK_PREFIX)) return true;

  const metadata = (message as { metadata?: { fallback?: boolean } }).metadata;
  if (metadata?.fallback === true) return true;

  for (const part of message.parts) {
    if (
      part.type === "data-fallback" ||
      (part.type.startsWith("data-") &&
        (part as { data?: { fallback?: boolean } }).data?.fallback === true)
    ) {
      return true;
    }
  }
  return false;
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
  const { conversationId } = useChatContext();
  const [openSource, setOpenSource] = useState<SourceBadgeData | null>(null);

  if (message.role === "user") {
    const userText = joinTextParts(message);
    return (
      <div className="flex w-full justify-end">
        <div className="w-fit max-w-[80%] rounded-[16px_16px_4px_16px] bg-primary px-4 py-2.5 text-[15px] leading-relaxed text-white">
          <p className="whitespace-pre-wrap break-words">{userText}</p>
        </div>
      </div>
    );
  }

  const text = joinTextParts(message);
  const isPersistedMessage = conversationId && isPersisted;
  const fallback = isFallback(message, text);

  if (fallback) {
    return (
      <div className="flex flex-col gap-2">
        <FallbackMessage />
        {isPersistedMessage && (
          <div className="pl-[38px]">
            <FeedbackButtons
              messageId={message.id as Id<"messages">}
              conversationId={conversationId}
            />
          </div>
        )}
      </div>
    );
  }

  const seenSourceKeys = new Set<string>();
  const sources: SourceBadgeData[] = message.parts
    .flatMap((part) => (isSourcesPart(part) ? part.data.sources : []))
    .filter((s) => {
      const key = s.documentId ?? s.documentTitle;
      if (seenSourceKeys.has(key)) return false;
      seenSourceKeys.add(key);
      return true;
    });
  const suggestions: string[] = message.parts.flatMap((part) =>
    isFollowupsPart(part) ? part.data.suggestions : []
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2.5">
        <EggbertLogo size={28} />
        <div className="flex-1 rounded-[4px_12px_12px_12px] border border-border bg-white px-[18px] py-3.5 text-[15px] leading-relaxed">
          <div
            className={cn(
              "prose prose-sm max-w-none",
              "[&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_li]:my-0.5",
              "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs"
            )}
          >
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
          </div>

          {sources.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {sources.map((s, i) => (
                <SourceBadge
                  key={`${s.documentId}-${s.page ?? i}`}
                  documentId={s.documentId}
                  documentTitle={s.documentTitle}
                  page={s.page}
                  snippet={s.snippet}
                  driveWebViewLink={s.driveWebViewLink}
                  driveFileId={s.driveFileId}
                  mimeType={s.mimeType}
                  onClick={() => setOpenSource(s)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {suggestions.length > 0 && onSuggestionClick && (
        <div className="flex flex-wrap gap-2 pl-[38px]">
          {suggestions.map((suggestion) => (
            <Button
              key={suggestion}
              variant="outline"
              size="sm"
              className="h-auto rounded-full border-violet-200 px-3 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary"
              onClick={() => onSuggestionClick(suggestion)}
            >
              {suggestion}
            </Button>
          ))}
        </div>
      )}

      {isPersistedMessage && (
        <div className="pl-[38px]">
          <FeedbackButtons
            messageId={message.id as Id<"messages">}
            conversationId={conversationId}
          />
        </div>
      )}

      <SourceDrawer
        source={openSource}
        open={openSource !== null}
        onOpenChange={(v) => {
          if (!v) setOpenSource(null);
        }}
      />
    </div>
  );
}
