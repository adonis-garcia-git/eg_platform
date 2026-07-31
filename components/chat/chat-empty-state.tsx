"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { EggbertLogo } from "@/components/ui/eggbert-logo";
// Shared with the semantic-cache pre-warm (app/api/prewarm) so these exact
// questions are always answered from cache.
import { SUGGESTED_QUESTIONS as SUGGESTIONS } from "@/lib/constants";

interface ChatEmptyStateProps {
  onSuggestionClick: (suggestion: string) => void;
}

export function ChatEmptyState({ onSuggestionClick }: ChatEmptyStateProps) {
  const course = useQuery(api.courses.getActive);

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8 py-10 text-center">
      <EggbertLogo size={72} />
      <h2 className="mt-5 text-2xl font-bold tracking-tight text-foreground">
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
              className="rounded-lg border border-border bg-white p-3 text-left transition-all hover:border-primary hover:shadow-md"
            >
              <span className="text-[13px] text-foreground">{suggestion}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
