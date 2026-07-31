"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertTriangle, Check } from "lucide-react";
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

interface VerifiedPart {
  type: "data-verified";
  // `pending: true` streams while the post-answer verification runs; the
  // same part is then updated in place with the final verdict.
  data: { pending?: boolean; verified?: boolean; unsupported?: number };
}

interface StatusPart {
  type: "data-status";
  data: {
    stage: "searching" | "generating" | "verifying" | "done";
    passages?: number;
    documents?: number;
  };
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

function isVerifiedPart(part: unknown): part is VerifiedPart {
  return (
    typeof part === "object" &&
    part !== null &&
    (part as { type?: string }).type === "data-verified"
  );
}

function isStatusPart(part: unknown): part is StatusPart {
  return (
    typeof part === "object" &&
    part !== null &&
    (part as { type?: string }).type === "data-status"
  );
}

/** Real pipeline stage shown inside the bubble until the first token lands. */
function StageIndicator({ status }: { status: StatusPart["data"] }) {
  const label =
    status.stage === "generating"
      ? status.passages
        ? `Read ${status.passages} passage${status.passages === 1 ? "" : "s"} from ${status.documents} document${status.documents === 1 ? "" : "s"} — writing your answer`
        : "Writing your answer"
      : "Searching course materials";
  return (
    <span className="inline-flex items-center gap-2 text-[13px] font-medium text-violet-700">
      {label}
      <span className="flex items-center gap-1">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-primary"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
    </span>
  );
}

/** Inline citation marker rendered in place of a [n] token in the answer. */
function CitationMarker({
  index,
  verified,
  onClick,
}: {
  index: number;
  verified?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border px-1 align-super text-[10px] font-semibold transition-colors",
        verified === false
          ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100"
          : "border-violet-300 bg-violet-50 text-violet-700 hover:bg-violet-100"
      )}
    >
      {index}
    </button>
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

  const rawSources: SourceBadgeData[] = message.parts.flatMap((part) =>
    isSourcesPart(part) ? part.data.sources : []
  );
  // Numbered (verified) sources keep their order and are not deduped; legacy
  // unnumbered sources still dedupe by document.
  const hasIndexed = rawSources.some((s) => s.index !== undefined);
  let sources: SourceBadgeData[];
  if (hasIndexed) {
    sources = [...rawSources].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  } else {
    const seen = new Set<string>();
    sources = rawSources.filter((s) => {
      const key = s.documentId ?? s.documentTitle;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const sourceByIndex = new Map<number, SourceBadgeData>();
  for (const s of sources) {
    if (s.index !== undefined) sourceByIndex.set(s.index, s);
  }

  // Turn [n] markers into links the markdown renderer hands to CitationMarker.
  // Only convert markers that have a matching source.
  const renderedText = text.replace(/\[(\d+)\]/g, (m, n: string) =>
    sourceByIndex.has(Number(n)) ? `[${n}](#cite-${n})` : m
  );

  // Verification summary: prefer the live stream part; fall back to persisted
  // metadata when a saved message is reloaded.
  const meta = (
    message as {
      metadata?: { citationVerified?: boolean; unsupportedCitations?: number };
    }
  ).metadata;
  const verifiedPart = message.parts.find(isVerifiedPart) as
    | VerifiedPart
    | undefined;
  const verification =
    verifiedPart?.data ??
    (meta?.citationVerified !== undefined
      ? {
          verified: meta.citationVerified,
          unsupported: meta.unsupportedCitations ?? 0,
        }
      : null);

  // Live pipeline stage — drives the in-bubble indicator before the first
  // token arrives (replaces the fake rotating thinking phrases).
  const statusPart = message.parts.find(isStatusPart) as
    | StatusPart
    | undefined;
  const liveStage =
    statusPart && statusPart.data.stage !== "done"
      ? statusPart.data
      : undefined;

  const suggestions: string[] = message.parts.flatMap((part) =>
    isFollowupsPart(part) ? part.data.suggestions : []
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2.5">
        <EggbertLogo size={28} />
        <div className="flex-1 rounded-[4px_12px_12px_12px] border border-border bg-white px-[18px] py-3.5 text-[15px] leading-relaxed">
          {verification && (
            <div className="mb-2">
              {verification.pending ? (
                <span className="inline-flex animate-pulse items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                  <Check size={11} /> Verifying citations…
                </span>
              ) : verification.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  <Check size={11} /> Citations verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                  <AlertTriangle size={11} /> {verification.unsupported} citation
                  {(verification.unsupported ?? 0) === 1 ? "" : "s"} couldn&apos;t
                  be verified
                </span>
              )}
            </div>
          )}

          {!text && liveStage && <StageIndicator status={liveStage} />}

          <div className="answer-md">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                // Wide tables scroll inside the bubble instead of
                // stretching it.
                table: ({ children }) => (
                  <div className="answer-md-scroll">
                    <table>{children}</table>
                  </div>
                ),
                a: ({ href, children }) => {
                  if (typeof href === "string" && href.startsWith("#cite-")) {
                    const idx = Number(href.slice(6));
                    const src = sourceByIndex.get(idx);
                    return (
                      <CitationMarker
                        index={idx}
                        verified={src?.verified}
                        onClick={() => src && setOpenSource(src)}
                      />
                    );
                  }
                  return (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                    >
                      {children}
                    </a>
                  );
                },
              }}
            >
              {renderedText}
            </ReactMarkdown>
          </div>

          {sources.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {sources.map((s, i) => (
                <SourceBadge
                  key={`${s.documentId}-${s.index ?? s.page ?? i}`}
                  documentId={s.documentId}
                  documentTitle={s.documentTitle}
                  page={s.page}
                  snippet={s.snippet}
                  driveWebViewLink={s.driveWebViewLink}
                  driveFileId={s.driveFileId}
                  mimeType={s.mimeType}
                  index={s.index}
                  verified={s.verified}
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
