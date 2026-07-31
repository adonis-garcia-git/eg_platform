"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AssistantBadge } from "@/components/ui/assistant-badge";

export function FallbackMessage() {
  const course = useQuery(api.courses.getActive);

  return (
    <div className="flex items-start gap-2.5">
      <AssistantBadge size={32} muted />
      <div className="flex-1 rounded-[4px_12px_12px_12px] border border-border bg-muted px-[18px] py-3.5">
        <p className="mb-3 text-[15px] leading-relaxed text-foreground">
          I wasn&apos;t able to find a confident answer to that in the uploaded
          {course?.code ?? "course"} materials.
        </p>
        <ul className="flex flex-col gap-1.5">
          {[
            "Check the course syllabus on Brightspace",
            "Ask your lab instructor or TA",
            "Post in the course discussion board",
          ].map((s) => (
            <li
              key={s}
              className="flex items-center gap-2 text-[13px] text-muted-foreground"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary/30" />
              {s}
            </li>
          ))}
        </ul>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 dark:border-amber-500/40 dark:bg-amber-500/10">
          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
            ⚠ Fallback response
          </span>
        </div>
      </div>
    </div>
  );
}
