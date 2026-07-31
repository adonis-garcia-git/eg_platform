"use client";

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
    <div className="flex flex-1 flex-col items-center justify-center px-8 py-10 text-center">
      <span className="rounded-full bg-[#EEE6F3] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-primary">
        EG 1004
      </span>
      <h2 className="mt-4 text-[26px] font-bold tracking-tight text-foreground">
        Hi, I&apos;m Eggbert!
      </h2>
      <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted-foreground">
        Your AI assistant for EG 1004. Ask me anything about labs, grading,
        lectures, or your semester project.
      </p>
      <p className="mt-1 text-[13px] text-violet-600">
        Every answer is cited from official course materials.
      </p>
      <div className="mt-8 grid w-full max-w-lg grid-cols-1 gap-2.5 sm:grid-cols-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            onClick={() => onSuggestionClick(suggestion)}
            className="rounded-[10px] border border-border bg-white p-3 text-left transition-all hover:border-primary hover:shadow-md"
          >
            <span className="mb-1 block text-[11px] font-bold text-primary">
              Try asking
            </span>
            <span className="text-[13px] text-foreground">{suggestion}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
