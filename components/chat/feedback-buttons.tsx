"use client";

import { useState, useCallback } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useChatContext } from "@/components/chat/chat-provider";
import { Button } from "@/components/ui/button";
import { ThumbsUp, ThumbsDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel";

interface FeedbackButtonsProps {
  messageId: Id<"messages">;
  conversationId: Id<"conversations">;
}

export function FeedbackButtons({
  messageId,
  conversationId,
}: FeedbackButtonsProps) {
  const { sessionId, courseId } = useChatContext();
  const submitFeedback = useMutation(api.feedback.submit);
  const existing = useQuery(api.feedback.getByMessage, { messageId });

  const [showComment, setShowComment] = useState(false);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const currentVote = existing?.vote ?? null;

  const handleVote = useCallback(
    async (vote: "up" | "down") => {
      if (!courseId) return;
      try {
        await submitFeedback({
          messageId,
          conversationId,
          courseId,
          vote,
          sessionId,
        });
        if (vote === "down") {
          setShowComment(true);
        } else {
          setShowComment(false);
        }
      } catch {
        toast.error("Failed to submit feedback");
      }
    },
    [courseId, messageId, conversationId, sessionId, submitFeedback]
  );

  const handleCommentSubmit = useCallback(async () => {
    if (!courseId || !comment.trim()) return;
    setSubmitting(true);
    try {
      await submitFeedback({
        messageId,
        conversationId,
        courseId,
        vote: "down",
        comment: comment.trim(),
        sessionId,
      });
      setShowComment(false);
      setComment("");
    } catch {
      toast.error("Failed to submit feedback");
    } finally {
      setSubmitting(false);
    }
  }, [courseId, messageId, conversationId, sessionId, comment, submitFeedback]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => handleVote("up")}
          className={cn(
            "text-muted-foreground hover:text-primary",
            currentVote === "up" && "text-primary"
          )}
          aria-label="Helpful"
        >
          <ThumbsUp
            className="h-3.5 w-3.5"
            fill={currentVote === "up" ? "currentColor" : "none"}
          />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => handleVote("down")}
          className={cn(
            "text-muted-foreground hover:text-destructive",
            currentVote === "down" && "text-destructive"
          )}
          aria-label="Not helpful"
        >
          <ThumbsDown
            className="h-3.5 w-3.5"
            fill={currentVote === "down" ? "currentColor" : "none"}
          />
        </Button>
      </div>
      {showComment && (
        <div className="flex gap-2">
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="What was wrong? (optional)"
            maxLength={500}
            rows={2}
            className="flex-1 resize-none rounded-md border bg-background px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-primary/20"
          />
          <Button
            size="sm"
            onClick={handleCommentSubmit}
            disabled={submitting}
          >
            Submit
          </Button>
        </div>
      )}
    </div>
  );
}
