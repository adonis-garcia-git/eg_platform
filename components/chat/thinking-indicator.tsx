"use client";

import { AssistantBadge } from "@/components/ui/assistant-badge";

/**
 * Pre-stream indicator shown between send and the first server event.
 * The pipeline's first real stage is retrieval, so that's what it says —
 * once the stream opens, the in-bubble StageIndicator takes over with
 * live stages (searching → writing → verifying).
 */
export function ThinkingIndicator() {
  return (
    <div className="flex items-start gap-2.5">
      <div className="animate-pulse-soft">
        <AssistantBadge size={32} />
      </div>
      <div className="flex items-center gap-2 rounded-[4px_12px_12px_12px] border border-primary/20 bg-gradient-to-br from-accent/60 to-card px-4 py-3 shadow-sm">
        <span className="text-[13px] font-medium text-primary">
          Searching course materials
        </span>
        <span className="flex items-center gap-1">
          <span
            className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary"
            style={{ animationDelay: "0ms" }}
          />
          <span
            className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary"
            style={{ animationDelay: "150ms" }}
          />
          <span
            className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary"
            style={{ animationDelay: "300ms" }}
          />
        </span>
      </div>
    </div>
  );
}
