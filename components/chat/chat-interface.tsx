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
import { deriveInstantTitle } from "@/lib/utils";
import { messagesSignature } from "@/lib/chat/history-sync";
import { shouldSendReview } from "@/lib/chat/review-dispatch";
import { friendlyChatError, GENERIC_CHAT_ERROR } from "@/lib/chat-errors";

export function ChatInterface() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { sessionId, courseId, courseLoading, conversationId, setConversationId } =
    useChatContext();
  const createConversation = useMutation(api.conversations.create);
  const generateUploadUrl = useMutation(api.studentWork.generateUploadUrl);
  const createWork = useMutation(api.studentWork.create);
  const [inputValue, setInputValue] = useState("");
  // In-flight send guard. The ref is the hard gate: it flips synchronously
  // inside doSend/submitReview, so two clicks in the same tick (before any
  // re-render) still can't both get through — useChat's `status` only
  // updates asynchronously, and the AI SDK's Chat has no internal guard:
  // two concurrent makeRequest calls interleave their writes and re-push
  // the same assistant message (duplicate React keys). `isSending` mirrors
  // the ref into state so every send affordance can also disable visually.
  const sendInFlightRef = useRef(false);
  // Which work-review submission has already been dispatched. The watchedWork
  // effect below fires from a Convex reactive query, so it can re-run (query
  // churn, a late render, Strict Mode) while `pendingReview` is still set;
  // keying the send on the one-time workId makes it single-flight — exactly
  // one request per submission, no duplicate assistant response.
  const reviewSentWorkIdRef = useRef<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [rateLimitMessage, setRateLimitMessage] = useState<string | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  // First message of a new conversation: the freshly created conversation id
  // is committed to state only after the stream settles. Setting it earlier
  // changes useChat's `id` mid-stream, which remounts onto a new chat
  // instance and leaves the live stream rendering into a detached one (the
  // answer would only appear after the Convex resync).
  const [pendingConvId, setPendingConvId] = useState<Id<"conversations"> | null>(
    null
  );
  // Stable chat id for a not-yet-committed conversation. Passing
  // `id: undefined` to useChat makes it recreate its Chat instance on every
  // render (`"id" in options && chatRef.current.id !== options.id` is always
  // true against the generated id), which detaches any in-flight stream.
  const [draftChatId, setDraftChatId] = useState(() => crypto.randomUUID());

  // Phase 5: work-review attachment state.
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [workType, setWorkType] = useState<
    "draft" | "lab_report" | "code"
  >("lab_report");
  const [selectedRubricId, setSelectedRubricId] = useState<string>("");
  const [pendingReview, setPendingReview] = useState<{
    workId: Id<"studentWork">;
    rubricDocumentId: string;
    workType: string;
    note: string;
  } | null>(null);

  const rubricOptions = useQuery(
    api.documents.listByCategoryPublic,
    courseId ? { courseId, category: "Rubrics" } : "skip"
  );
  const watchedWork = useQuery(
    api.studentWork.get,
    pendingReview ? { workId: pendingReview.workId } : "skip"
  );

  // Load existing messages when viewing a conversation
  const existingMessages = useQuery(
    api.messages.list,
    conversationId ? { conversationId } : "skip"
  );

  // Warm the Convex query cache for a not-yet-committed conversation while
  // its first answer streams, so the post-stream remount rebuilds instantly
  // instead of flashing the loading skeleton.
  useQuery(
    api.messages.list,
    pendingConvId && !conversationId
      ? { conversationId: pendingConvId }
      : "skip"
  );

  const { messages, setMessages, sendMessage, status } = useChat({
    id: conversationId ?? draftChatId,
    onError: (error) => {
      // Every failure gets a visible banner. HTTP errors carry the server's
      // own copy (rate limits, budget cap) in a JSON body; anything
      // unparseable falls back to a generic student-readable message.
      setRateLimitMessage(friendlyChatError(error.message));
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
        index?: number;
        verified?: boolean;
      }>;
      metadata?: {
        citationVerified?: boolean;
        unsupportedCitations?: number;
        followUps?: string[];
      };
    };
    const convex = existingMessages as ConvexMessage[];

    // Full rebuild when useChat is empty (fresh mount / post-commit remount)
    // — and also when Convex has MORE rows than useChat while idle: the
    // patch path below can only swap ids in place, never append, so a
    // rebuild that raced ahead of the assistant row would otherwise never
    // show it.
    const behindConvex =
      convex.length > messages.length &&
      status !== "submitted" &&
      status !== "streaming";

    if (messages.length === 0 || behindConvex) {
      // Nothing on either side: skip the rebuild. Calling setMessages([])
      // here creates a fresh array identity on every pass, which re-triggers
      // this effect and loops until React aborts with "Maximum update depth
      // exceeded" (reachable when the first message of a conversation errors
      // before anything is persisted).
      if (convex.length === 0 && messages.length === 0) {
        if (!historyLoaded) setHistoryLoaded(true);
        return;
      }
      // Full rebuild
      const lastIdx = convex.length - 1;
      const uiMessages: UIMessage[] = convex.map((msg, idx) => {
        const parts: UIMessage["parts"] = [
          { type: "text" as const, text: msg.content },
        ];
        if (msg.role === "assistant" && msg.sources?.length) {
          // Keep numbered (verified) sources in order; dedupe only legacy ones.
          const hasIndexed = msg.sources.some((s) => s.index !== undefined);
          let list = msg.sources;
          if (hasIndexed) {
            list = [...msg.sources].sort(
              (a, b) => (a.index ?? 0) - (b.index ?? 0)
            );
          } else {
            const seen = new Set<string>();
            list = msg.sources.filter((s) => {
              const key = s.documentId ?? s.documentTitle;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          }
          parts.push({
            type: "data-sources",
            data: {
              sources: list.map((s) => ({
                documentId: s.documentId,
                documentTitle: s.documentTitle,
                page: s.pageNumber,
                snippet: s.snippet,
                index: s.index,
                verified: s.verified,
              })),
            },
          } as UIMessage["parts"][number]);
          if (msg.metadata?.citationVerified !== undefined) {
            parts.push({
              type: "data-verified",
              data: {
                verified: msg.metadata.citationVerified,
                unsupported: msg.metadata.unsupportedCitations ?? 0,
              },
            } as UIMessage["parts"][number]);
          }
        }
        // Follow-up chips only make sense on the latest answer.
        if (
          msg.role === "assistant" &&
          idx === lastIdx &&
          msg.metadata?.followUps?.length
        ) {
          parts.push({
            type: "data-followups",
            data: { suggestions: msg.metadata.followUps },
          } as UIMessage["parts"][number]);
        }
        return {
          id: msg._id,
          role: msg.role,
          parts,
        };
      });
      // Only write when the rebuild would actually change what's rendered.
      // Without this guard an empty conversation (convex=[] and useChat=[])
      // rebuilds to [] and setMessages([]) hands React a fresh array every
      // render; since `messages` is a dependency, the effect retriggers
      // itself into "Maximum update depth exceeded". See messagesSignature.
      if (messagesSignature(uiMessages) !== messagesSignature(messages)) {
        setMessages(uiMessages);
      }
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
  }, [existingMessages, historyLoaded, messages, setMessages, status]);

  // Reset historyLoaded + panel state when conversation changes so the
  // sources panel can re-open cleanly for the new conversation's first
  // answer with sources. Leaving a conversation (New Chat) also needs a
  // fresh draft chat id so the empty state starts on a clean Chat instance.
  useEffect(() => {
    setHistoryLoaded(false);
    setPanelOpen(false);
    if (!conversationId) {
      setDraftChatId(crypto.randomUUID());
    }
  }, [conversationId]);

  // After a stream finishes, force a re-sync from Convex so AI SDK's
  // client-generated message IDs get replaced with real Convex doc _ids.
  // Without this, feedback buttons can't find the message in Convex.
  useEffect(() => {
    if (status === "ready" && conversationId) {
      setHistoryLoaded(false);
    }
  }, [status, conversationId]);

  // Commit the deferred conversation id once the first exchange SETTLES —
  // i.e. on the streaming→ready/error transition, never before the stream
  // has started (at send time the status is still "ready", and committing
  // then would remount useChat mid-send). The remount this triggers
  // rebuilds the finished messages from Convex seamlessly.
  const prevStatusRef = useRef(status);
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;
    if (!pendingConvId) return;
    const settled = status === "ready" || status === "error";
    const wasActive = prev === "submitted" || prev === "streaming";
    if (settled && wasActive) {
      setPendingConvId(null);
      setConversationId(pendingConvId);
    }
  }, [status, pendingConvId, setConversationId]);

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
  // `settling` is true while that message is still generating/verifying: its
  // sources are the retrieved (provisional) set, not the final cited set. It
  // is read from the message's own data-status part (stage !== "done"), so a
  // reloaded/cached message — which has no status part — is never treated as
  // settling.
  const latestAssistantWithSources = useMemo<{
    id: string;
    sources: SourceBadgeData[];
    settling: boolean;
  } | null>(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role !== "assistant") continue;
      const collected: SourceBadgeData[] = [];
      let statusStage: string | undefined;
      for (const part of msg.parts) {
        const type =
          typeof part === "object" && part !== null
            ? (part as { type?: string }).type
            : undefined;
        if (type === "data-sources") {
          const data = (part as { data?: { sources?: SourceBadgeData[] } })
            .data;
          if (data?.sources) collected.push(...data.sources);
        } else if (type === "data-status") {
          statusStage = (part as { data?: { stage?: string } }).data?.stage;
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
      return {
        id: msg.id,
        sources: deduped,
        settling: statusStage !== undefined && statusStage !== "done",
      };
    }
    return null;
  }, [messages]);
  const sourcesSettling = latestAssistantWithSources?.settling ?? false;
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
  // current answer only. Desktop only: on small viewports the panel is a
  // bottom sheet that would cover the answer mid-read, so it opens only via
  // the sources chip.
  useEffect(() => {
    if (
      latestAssistantWithSources &&
      latestAssistantWithSources.sources.length > 0 &&
      window.matchMedia("(min-width: 768px)").matches
    ) {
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

  // Auto-scroll on new messages. Skipped for the empty state — scrolling
  // there shoves the greeting under the top bar on short viewports.
  useEffect(() => {
    if (messages.length === 0 && !pendingUserText) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, status, pendingUserText]);

  const doSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!courseId || !trimmed) return;
      if (sendInFlightRef.current) return;
      sendInFlightRef.current = true;
      setIsSending(true);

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
            // Instant title so the conversation is never shown as "Untitled";
            // the generated 3-8 word title replaces it once ready.
            title: deriveInstantTitle(trimmed),
          });
          window.history.pushState(null, "", `/chat/${convId}`);
        }

        if (!conversationId) {
          setPendingConvId(convId);
        }

        await sendMessage(
          { text: trimmed },
          { body: { courseId, conversationId: convId, sessionId } }
        );
      } catch (err) {
        console.error("[chat] send failed:", err);
        setPendingUserText(null);
        // Surface a friendly banner even when the failure happens before the
        // stream opens (e.g. conversation-create failed).
        setRateLimitMessage(GENERIC_CHAT_ERROR);
      } finally {
        // sendMessage resolves only after the stream fully settles, so the
        // guard covers the entire in-flight window.
        sendInFlightRef.current = false;
        setIsSending(false);
      }
    },
    [
      courseId,
      conversationId,
      sessionId,
      createConversation,
      sendMessage,
    ]
  );

  // Phase 5: submit an attached file for rubric-aligned review. Uploads the
  // file, creates the studentWork row (which schedules parsing), then waits for
  // parsing to finish (via the watchedWork query effect below) before sending.
  const submitReview = useCallback(async () => {
    if (!courseId || !attachedFile || !selectedRubricId) return;
    if (sendInFlightRef.current) return;
    sendInFlightRef.current = true;
    setIsSending(true);
    const note = inputValue.trim();

    setRateLimitMessage(null);
    setInputValue("");
    setPendingUserText(note || `Please review my ${attachedFile.name}.`);

    try {
      let convId: Id<"conversations"> = conversationId!;
      if (!conversationId) {
        convId = await createConversation({
          courseId,
          sessionId,
          title: deriveInstantTitle(
            note || `Review my ${attachedFile.name}`
          ),
        });
        window.history.pushState(null, "", `/chat/${convId}`);
        setConversationId(convId);
      }

      const uploadUrl = await generateUploadUrl();
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          "Content-Type": attachedFile.type || "application/octet-stream",
        },
        body: attachedFile,
      });
      if (!res.ok) throw new Error("Upload failed");
      const { storageId } = await res.json();

      const workId = await createWork({
        courseId,
        conversationId: convId,
        workType,
        storageId,
        fileName: attachedFile.name,
        fileType: attachedFile.type || "text/plain",
        rubricDocumentId: selectedRubricId as Id<"documents">,
      });

      setPendingReview({
        workId,
        rubricDocumentId: selectedRubricId,
        workType,
        note,
      });
      setAttachedFile(null);
    } catch (err) {
      console.error("[review] submit failed:", err);
      setPendingUserText(null);
      setRateLimitMessage(
        "Couldn't upload that file. Please try again with a PDF, document, image, or text file."
      );
    } finally {
      // The upload phase is done; `pendingReview` keeps the input disabled
      // until parsing finishes and the deferred sendMessage takes over.
      sendInFlightRef.current = false;
      setIsSending(false);
    }
  }, [
    courseId,
    attachedFile,
    selectedRubricId,
    inputValue,
    conversationId,
    sessionId,
    createConversation,
    setConversationId,
    generateUploadUrl,
    createWork,
    workType,
  ]);

  // Once the uploaded submission is parsed, send the review request; the
  // critique streams back as a normal assistant message.
  useEffect(() => {
    if (!pendingReview || !watchedWork) return;
    if (watchedWork.status === "ready") {
      // Single-flight the review send: only once parsed, never while a send is
      // already in flight, and never twice for the same submission (a re-run of
      // this reactive effect must not duplicate the critique — two concurrent
      // sendMessage calls interleave their writes and corrupt the message).
      if (
        !shouldSendReview({
          status: watchedWork.status,
          inFlight: sendInFlightRef.current,
          lastSentWorkId: reviewSentWorkIdRef.current,
          workId: pendingReview.workId,
        })
      ) {
        return;
      }
      reviewSentWorkIdRef.current = pendingReview.workId;

      const { rubricDocumentId, workType: wt, note, workId } = pendingReview;
      const convId = conversationId;
      setPendingReview(null);
      sendInFlightRef.current = true;
      setIsSending(true);
      sendMessage(
        { text: note || `Please review my ${wt.replace("_", " ")}.` },
        {
          body: {
            courseId,
            conversationId: convId,
            sessionId,
            workId,
            rubricDocumentId,
            workType: wt,
          },
        }
      ).finally(() => {
        sendInFlightRef.current = false;
        setIsSending(false);
      });
    } else if (watchedWork.status === "error") {
      setPendingReview(null);
      setPendingUserText(null);
      setRateLimitMessage(
        watchedWork.errorMessage ??
          "Couldn't read that file. Please try a different format."
      );
    }
  }, [pendingReview, watchedWork, conversationId, courseId, sessionId, sendMessage]);

  // Default the rubric selection to the first available rubric.
  useEffect(() => {
    if (!selectedRubricId && rubricOptions && rubricOptions.length > 0) {
      setSelectedRubricId(rubricOptions[0]._id);
    }
  }, [rubricOptions, selectedRubricId]);

  const handleSuggestionClick = useCallback(
    (suggestion: string) => {
      doSend(suggestion);
    },
    [doSend]
  );

  const onSubmit = useCallback(() => {
    if (attachedFile) {
      submitReview();
    } else {
      doSend(inputValue);
    }
  }, [attachedFile, submitReview, doSend, inputValue]);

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
          <div
            role="alert"
            className="mx-4 mt-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {rateLimitMessage}
          </div>
        )}
        {/* Mobile sources entry point: a slim chip bar under the top bar —
            the floating mid-viewport tab would sit on top of the prose. */}
        {!panelOpen && enrichedSources.length > 0 && (
          <div className="flex justify-end border-b border-border bg-background px-4 py-1.5 md:hidden">
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/20"
            >
              <FileText className="h-3.5 w-3.5" />
              {/* Neutral while the cited set is still settling — no count that
                  would then tick down. */}
              {sourcesSettling
                ? "Sources"
                : `${enrichedSources.length} source${enrichedSources.length === 1 ? "" : "s"}`}
            </button>
          </div>
        )}
        {feedbackBlocking && (
          <div className="mx-4 mt-2 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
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
              suggestionsDisabled={
                isSending ||
                status === "submitted" ||
                status === "streaming" ||
                pendingReview !== null
              }
            />
          )}
        </div>
        <ChatInput
          value={inputValue}
          onChange={setInputValue}
          onSubmit={onSubmit}
          isLoading={
            isSending ||
            status === "submitted" ||
            status === "streaming" ||
            pendingReview !== null
          }
          disabled={noCourse || feedbackBlocking}
          attachedFile={attachedFile}
          onAttach={setAttachedFile}
          onClearAttach={() => setAttachedFile(null)}
          workType={workType}
          onWorkTypeChange={setWorkType}
          rubricOptions={rubricOptions ?? []}
          selectedRubricId={selectedRubricId}
          onSelectRubric={setSelectedRubricId}
        />
      </div>

      {!panelOpen && enrichedSources.length > 0 && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          aria-label={`Show ${enrichedSources.length} source${enrichedSources.length === 1 ? "" : "s"}`}
          className="group fixed right-0 top-1/2 z-20 hidden -translate-y-1/2 items-center gap-1.5 rounded-l-full border border-r-0 border-primary/25 bg-card py-2.5 pl-3 pr-2.5 shadow-md transition-all hover:bg-accent hover:pr-3.5 md:flex"
        >
          <ChevronLeft className="h-4 w-4 text-primary transition-transform group-hover:-translate-x-0.5" />
          <FileText className="h-4 w-4 text-primary" />
          {/* Hide the number while settling so it never ticks down. */}
          {!sourcesSettling && (
            <span className="text-[11px] font-semibold text-primary">
              {enrichedSources.length}
            </span>
          )}
        </button>
      )}

      <ChatSourcesPanel
        sources={enrichedSources}
        open={panelOpen && enrichedSources.length > 0}
        onClose={() => setPanelOpen(false)}
        settling={sourcesSettling}
      />
    </div>
  );
}

