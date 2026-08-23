"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
// Shared with the semantic-cache pre-warm (app/api/prewarm) so these exact
// questions are always answered from cache.
import { SUGGESTED_QUESTIONS as SUGGESTIONS } from "@/lib/constants";

interface ChatEmptyStateProps {
  onSuggestionClick: (suggestion: string) => void;
}

/**
 * First-run canvas with the sign-in panel's brand energy: violet-pale
 * ground, the circle motif at low opacity, violet-tint card hovers.
 * Deliberately mascot-free.
 */
export function ChatEmptyState({ onSuggestionClick }: ChatEmptyStateProps) {
  const course = useQuery(api.courses.getActive);

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-muted px-8 py-10 text-center">
      {/* Circle motif — the sign-in brand panel's signature, in violet-on-pale */}
      <div className="pointer-events-none absolute -right-24 -top-24 h-[340px] w-[340px] rounded-full border border-primary/10" />
      <div className="pointer-events-none absolute -left-16 bottom-24 h-[240px] w-[240px] rounded-full border border-primary/[0.07]" />
      <div className="pointer-events-none absolute -bottom-10 right-14 h-[150px] w-[150px] rounded-full bg-primary/[0.04]" />

      <div className="relative flex w-full flex-col items-center">
        <div className="mb-5 h-0.5 w-9 rounded-sm bg-primary/30" />
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Hi, I&apos;m Eggbert!
        </h2>
        <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted-foreground">
          Your AI assistant for {course?.code ?? "your course"}. Ask me anything
          about labs, grading, lectures, or your semester project.
        </p>
        <p className="mt-1 text-[13px] font-medium text-primary">
          Every answer is cited from official course materials.
        </p>
        <div className="mt-8 w-full max-w-lg">
          <div className="mb-2 text-left text-[11px] font-bold uppercase tracking-wide text-primary">
            Try asking
          </div>
          <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                onClick={() => onSuggestionClick(suggestion)}
                className="elev-raise rounded-lg border border-border bg-card p-3 text-left hover:bg-accent/40"
              >
                <span className="text-[13px] text-foreground">{suggestion}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
