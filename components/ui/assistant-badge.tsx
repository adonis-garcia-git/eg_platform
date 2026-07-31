import { cn } from "@/lib/utils";

interface AssistantBadgeProps {
  size?: number;
  muted?: boolean;
}

// Flat monogram avatar for the assistant. The mascot graphic was removed by
// product decision (Jul 2026); "Eggbert" lives on in copy only, and this badge
// anchors the surfaces that need a visual speaker mark (messages, thinking
// indicator). muted renders the gray fallback treatment.
export function AssistantBadge({ size = 28, muted = false }: AssistantBadgeProps) {
  return (
    <div
      role="img"
      aria-label="Eggbert"
      className={cn(
        "flex shrink-0 select-none items-center justify-center rounded-full font-bold text-white",
        muted ? "bg-gray-400" : "bg-primary"
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.46) }}
    >
      E
    </div>
  );
}
