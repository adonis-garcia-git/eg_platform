"use client";

import { AssistantBadge } from "@/components/ui/assistant-badge";

const THINKING_PHRASES = [
  "Thinking",
  "Searching course materials",
  "Reading the syllabus",
  "Verifying citations",
  "Cracking this open",
];

export function ThinkingIndicator() {
  // Pick a phrase deterministically per mount so it doesn't churn on re-render.
  const phrase =
    THINKING_PHRASES[Math.floor(Math.random() * THINKING_PHRASES.length)];

  return (
    <div className="flex items-start gap-2.5">
      <div className="animate-pulse-soft">
        <AssistantBadge size={28} />
      </div>
      <div className="flex items-center gap-2 rounded-[4px_14px_14px_14px] border border-violet-200 bg-gradient-to-br from-violet-50 to-white px-4 py-3 shadow-sm">
        <span className="text-[13px] font-medium text-violet-700">
          Eggbert is {phrase.toLowerCase()}
        </span>
        <span className="flex items-center gap-1">
          <span
            className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-primary"
            style={{ animationDelay: "0ms" }}
          />
          <span
            className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-primary"
            style={{ animationDelay: "150ms" }}
          />
          <span
            className="h-1.5 w-1.5 animate-bounce-dot rounded-full bg-primary"
            style={{ animationDelay: "300ms" }}
          />
        </span>
      </div>
    </div>
  );
}
