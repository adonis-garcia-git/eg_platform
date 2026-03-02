"use client";

import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";

const SUGGESTIONS = [
  "When is the midterm exam?",
  "How are labs graded?",
  "When are assignments due?",
  "What tools do we use in lab?",
  "How do I submit on Brightspace?",
  "What's the attendance policy?",
];

interface ChatEmptyStateProps {
  onSuggestionClick: (suggestion: string) => void;
}

export function ChatEmptyState({ onSuggestionClick }: ChatEmptyStateProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
        <GraduationCap className="h-8 w-8 text-primary" />
      </div>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">
        Ask anything about your course
      </h1>
      <p className="mt-2 text-center text-muted-foreground">
        Get instant answers from your course materials — syllabi, labs, assignments, and more.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <Button
            key={suggestion}
            variant="outline"
            className="rounded-full text-sm"
            onClick={() => onSuggestionClick(suggestion)}
          >
            {suggestion}
          </Button>
        ))}
      </div>
      <p className="mt-12 max-w-md text-center text-xs text-muted-foreground">
        AI-generated from course materials. Verify with your instructor for graded work.
      </p>
    </div>
  );
}
