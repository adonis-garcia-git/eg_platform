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
import { ChatSourcesPanel } from "@/components/chat/chat-sources-panel";
import type { SourceBadgeData } from "@/components/ui/source-badge";
import { AlertTriangle, ChevronLeft, FileText, ThumbsDown, ThumbsUp } from "lucide-react";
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
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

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
      // If we never got a response, drop the pending bubble.
      setPendingUserText(null);
    },
  });

  // Sync existing Convex messages into useChat. Two paths:
  //
  //  - Initial load (useChat is empty): full rebuild — messages, parts, etc.
  //    Used when navigating to an existing conversation or on first mount
  //    of an existing chat.
  //
  //  - Post-stream resync (useChat already has streamed messages): patch IDs
  //    in place. Preserves the streamed data parts (data-sources, etc.) that
  //    aren't always present in Convex (e.g. cached-response path doesn't
  //    persist sources). Only swaps client-generated IDs for the real Convex
  //    IDs so feedback buttons can find the persisted message.
  useEffect(() => {
    if (!existingMessages) return;

    type ConvexMessage = {
      _id: string;
      role: "user" | "assistant";
      content: string;
      sources?: Array<{
        documentId?: string;
        documentTitle: string;
        snippet: string;
        pageNumber?: number;
      }>;
    };
    const convex = existingMessages as ConvexMessage[];

    if (messages.length === 0) {
      // Full rebuild
      const uiMessages: UIMessage[] = convex.map((msg) => {
        const parts: UIMessage["parts"] = [
          { type: "text" as const, text: msg.content },
        ];
        if (msg.role === "assistant" && msg.sources?.length) {
          const seen = new Set<string>();
          const deduped = msg.sources.filter((s) => {
            const key = s.documentId ?? s.documentTitle;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          parts.push({
            type: "data-sources",
            data: {
              sources: deduped.map((s) => ({
                documentId: s.documentId,
                documentTitle: s.documentTitle,
                page: s.pageNumber,
                snippet: s.snippet,
              })),
            },
          } as UIMessage["parts"][number]);
        }
        return {
          id: msg._id,
          role: msg.role,
          parts,
        };
      });
      setMessages(uiMessages);
      if (!historyLoaded) setHistoryLoaded(true);
      return;
    }

    // Patch-in-place: only swap IDs for messages that exist in Convex AND
    // have a different client-generated id. Skip if nothing needs patching
    // to avoid an infinite update loop.
    const needsPatch = messages.some((m, i) => {
      const cv = convex[i];
      return cv && cv.role === m.role && cv._id !== m.id;
    });
    if (needsPatch) {
      const patched = messages.map((m, i) => {
        const cv = convex[i];
        if (cv && cv.role === m.role && cv._id !== m.id) {
          return { ...m, id: cv._id };
        }
        return m;
      });
      setMessages(patched);
    }
    if (!historyLoaded) setHistoryLoaded(true);
  }, [existingMessages, historyLoaded, messages, setMessages]);

  // Reset historyLoaded + panel state when conversation changes so the
  // sources panel can re-open cleanly for the new conversation's first
  // answer with sources.
  useEffect(() => {
    setHistoryLoaded(false);
    setPanelOpen(false);
  }, [conversationId]);

  // After a stream finishes, force a re-sync from Convex so AI SDK's
  // client-generated message IDs get replaced with real Convex doc _ids.
  // Without this, feedback buttons can't find the message in Convex.
  useEffect(() => {
    if (status === "ready" && conversationId) {
      setHistoryLoaded(false);
    }
  }, [status, conversationId]);

  // Once the user message has been picked up by useChat (it appears in the
  // messages array OR the status flips to a non-ready state), drop the local
  // pending bubble. We do this with two complementary signals so the bubble
  // can never get stuck if one path doesn't fire.
  useEffect(() => {
    if (!pendingUserText) return;

    // Signal 1: status moved past "ready" → useChat is processing.
    if (status === "submitted" || status === "streaming") {
      setPendingUserText(null);
      return;
    }

    // Signal 2: a user message with the same text appears in the array.
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role !== "user") continue;
      const text = msg.parts
        .filter(
          (p): p is Extract<typeof p, { type: "text" }> => p.type === "text"
        )
        .map((p) => p.text)
        .join("");
      if (text.trim() === pendingUserText.trim()) {
        setPendingUserText(null);
        return;
      }
    }
  }, [status, pendingUserText, messages]);

  // Set of Convex-persisted message IDs — used to gate FeedbackButtons.
  const persistedIds = useMemo(() => {
    const ids = new Set<string>();
    if (existingMessages) {
      for (const msg of existingMessages) ids.add(msg._id);
    }
    return ids;
  }, [existingMessages]);

  // ── Latest assistant sources (drives the right-side panel) ───────────
  const latestAssistantWithSources = useMemo<{
    id: string;
    sources: SourceBadgeData[];
  } | null>(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role !== "assistant") continue;
      const collected: SourceBadgeData[] = [];
      for (const part of msg.parts) {
        if (
          typeof part === "object" &&
          part !== null &&
          (part as { type?: string }).type === "data-sources"
        ) {
          const data = (part as { data?: { sources?: SourceBadgeData[] } })
            .data;
          if (data?.sources) collected.push(...data.sources);
        }
      }
      if (collected.length === 0) continue;
      // Dedupe by documentId (or title fallback) — chunk-level sources can
      // produce multiple entries for the same doc.
      const seen = new Set<string>();
      const deduped = collected.filter((s) => {
        const key = s.documentId ?? s.documentTitle;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return { id: msg.id, sources: deduped };
    }
    return null;
  }, [messages]);
  const latestSources = useMemo<SourceBadgeData[]>(
    () => latestAssistantWithSources?.sources ?? [],
    [latestAssistantWithSources]
  );

  // Fetch live storage URLs / drive links for the docs cited in the latest
  // answer — needed because persisted sources only carry id+title+snippet,
  // not the per-render storage URL.
  const sourceDocIdsKey = useMemo(
    () => latestSources.map((s) => s.documentId).filter(Boolean).join("|"),
    [latestSources]
  );
  const sourceDocIds = useMemo(
    () =>
      sourceDocIdsKey
        ? (sourceDocIdsKey.split("|") as Id<"documents">[])
        : [],
    [sourceDocIdsKey]
  );
  const driveLinks = useQuery(
    api.documents.getDriveLinksPublic,
    sourceDocIds.length > 0 ? { documentIds: sourceDocIds } : "skip"
  );

  const enrichedSources = useMemo<SourceBadgeData[]>(() => {
    if (!driveLinks) return latestSources;
    return latestSources.map((s) => {
      const links = s.documentId ? driveLinks[s.documentId] : undefined;
      if (!links) return s;
      return {
        ...s,
        storageUrl: s.storageUrl ?? links.storageUrl,
        driveWebViewLink: s.driveWebViewLink ?? links.driveWebViewLink,
        driveFileId: s.driveFileId ?? links.driveFileId,
        mimeType: s.mimeType ?? links.mimeType,
      };
    });
  }, [latestSources, driveLinks]);

  // Auto-open the panel whenever a new assistant message with sources lands.
  // Keying on the message ID (not the source list) means follow-ups that cite
  // the same documents still trigger a re-open — closing applies to the
  // current answer only.
  useEffect(() => {
    if (latestAssistantWithSources && latestAssistantWithSources.sources.length > 0) {
      setPanelOpen(true);
    }
  }, [latestAssistantWithSources?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Require-feedback gate ────────────────────────────────────────────
  const course = useQuery(api.courses.getActive);
  const requireFeedback = course?.settings?.requireFeedback ?? false;
  const lastAssistantPersistedId = useMemo(() => {
    if (!existingMessages) return null;
    for (let i = existingMessages.length - 1; i >= 0; i--) {
      const msg = existingMessages[i];
      if (msg.role === "assistant") return msg._id;
    }
    return null;
  }, [existingMessages]);
  const lastAssistantHasFeedback = useQuery(
    api.feedback.hasForMessage,
    requireFeedback && lastAssistantPersistedId
      ? { messageId: lastAssistantPersistedId }
      : "skip"
  );
  const feedbackBlocking =
    requireFeedback &&
    lastAssistantPersistedId !== null &&
    lastAssistantHasFeedback === false;

  // Auto-scroll on new messages
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, status, pendingUserText]);

  const doSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!courseId || !trimmed) return;

      // Synchronous UI updates first — input clears instantly, the user
      // sees their message bubble pop in immediately.
      setRateLimitMessage(null);
      setInputValue("");
      setPendingUserText(trimmed);

      try {
        let convId: Id<"conversations"> = conversationId!;

        if (!conversationId) {
          convId = await createConversation({
            courseId,
            sessionId,
          });
          window.history.pushState(null, "", `/chat/${convId}`);
        }

        await sendMessage(
          { text: trimmed },
          { body: { courseId, conversationId: convId, sessionId } }
        );

        // Set conversationId AFTER sendMessage to avoid remount race.
        if (!conversationId) {
          setConversationId(convId);
        }
      } catch (err) {
        console.error("[chat] send failed:", err);
        setPendingUserText(null);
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

  const isLoadingHistory =
    conversationId !== null && existingMessages === undefined;
  const isEmpty = messages.length === 0 && !pendingUserText;
  const noCourse = !courseLoading && !courseId;

  return (
    <div className="flex h-full">
      <div className="relative flex h-full min-w-0 flex-1 flex-col">
        {noCourse && (
          <div className="mx-4 mt-2 flex items-center gap-2 rounded-lg border border-yellow-500/50 bg-yellow-500/10 px-4 py-3 text-sm text-yellow-700 dark:text-yellow-400">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            No active course found. Chat is disabled until an admin activates
            a course.
          </div>
        )}
        {rateLimitMessage && (
          <div className="mx-4 mt-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {rateLimitMessage}
          </div>
        )}
        {feedbackBlocking && (
          <div className="mx-4 mt-2 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span className="flex items-center gap-1">
              <ThumbsUp className="h-3.5 w-3.5" />
              <ThumbsDown className="h-3.5 w-3.5" />
            </span>
            Rate the previous answer before asking your next question.
          </div>
        )}
        <div
          ref={scrollRef}
          className="flex flex-1 flex-col overflow-y-auto"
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
              pendingUserText={pendingUserText}
              isThinking={pendingUserText !== null || status === "submitted"}
            />
          )}
        </div>
        <ChatInput
          value={inputValue}
          onChange={setInputValue}
          onSubmit={onSubmit}
          isLoading={status === "submitted" || status === "streaming"}
          disabled={noCourse || feedbackBlocking}
        />
      </div>

      {!panelOpen && enrichedSources.length > 0 && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          aria-label={`Show ${enrichedSources.length} source${enrichedSources.length === 1 ? "" : "s"}`}
          className="group fixed right-0 top-1/2 z-20 flex -translate-y-1/2 items-center gap-1.5 rounded-l-full border border-r-0 border-violet-200 bg-white py-2.5 pl-3 pr-2.5 shadow-md transition-all hover:bg-violet-50 hover:pr-3.5"
        >
          <ChevronLeft className="h-4 w-4 text-primary transition-transform group-hover:-translate-x-0.5" />
          <FileText className="h-4 w-4 text-primary" />
          <span className="text-[11px] font-semibold text-primary">
            {enrichedSources.length}
          </span>
        </button>
      )}

      <ChatSourcesPanel
        sources={enrichedSources}
        open={panelOpen && enrichedSources.length > 0}
        onClose={() => setPanelOpen(false)}
      />
    </div>
  );
}

