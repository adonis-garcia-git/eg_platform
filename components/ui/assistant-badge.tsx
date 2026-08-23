import { cn } from "@/lib/utils";

interface AssistantBadgeProps {
  size?: number;
  muted?: boolean;
}

/**
 * The assistant's avatar mark: a flat NYU-violet rounded square with the
 * "EG" wordmark set in the brand type (DM Sans, inherited). Deliberately not
 * a letter stamped in a circle — this reads as a small logomark, not mascot
 * scaffolding. Flat by design: no gradient, gloss, or shadow.
 *
 * Self-contained and swappable:
 *   • To SWAP the mark, edit the single <span> below (e.g. drop in the
 *     General Engineering logomark), keeping the wrapper untouched.
 *   • To REMOVE the avatar entirely, delete the <AssistantBadge …/> usages in
 *     chat-message.tsx, thinking-indicator.tsx, and fallback-message.tsx.
 *
 * `muted` renders the gray fallback treatment (used by FallbackMessage).
 * Keep one size across the thinking indicator and the answer (currently 32).
 */
export function AssistantBadge({ size = 32, muted = false }: AssistantBadgeProps) {
  return (
    <div
      role="img"
      aria-label="EG course assistant"
      className={cn(
        "flex shrink-0 select-none items-center justify-center font-semibold uppercase tracking-tight",
        muted
          ? "bg-muted-foreground/25 text-muted-foreground"
          : "bg-primary text-primary-foreground"
      )}
      style={{
        width: size,
        height: size,
        // Rounded square (not a circle): radius scales with the mark.
        borderRadius: Math.round(size * 0.28),
        fontSize: Math.round(size * 0.4),
        lineHeight: 1,
      }}
    >
      EG
    </div>
  );
}
