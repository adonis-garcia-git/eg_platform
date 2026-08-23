"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface CheckResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

interface HealthResponse {
  ok: boolean;
  checkedAt: number;
  convex: CheckResult;
  anthropic: CheckResult;
  openrouter: CheckResult;
}

const POLL_INTERVAL_MS = 60_000;

export function HealthIndicator() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchHealth() {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const data = (await res.json()) as HealthResponse;
        if (!cancelled) {
          setHealth(data);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setHealth(null);
          setLoading(false);
        }
      }
    }

    fetchHealth();
    const id = setInterval(fetchHealth, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const color = loading
    ? "bg-muted-foreground/40"
    : health?.ok
      ? "bg-green-500"
      : "bg-red-500";

  const label = loading
    ? "Checking platform health…"
    : health?.ok
      ? "All dependencies healthy"
      : "One or more dependencies are degraded";

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className="flex items-center gap-1.5 rounded-md p-1.5 hover:bg-sidebar-accent"
          >
            <span
              className={cn("size-2.5 rounded-full", color, !loading && health?.ok && "animate-pulse")}
            />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right" className="max-w-xs">
          <p className="font-medium">{label}</p>
          {health ? (
            <ul className="mt-2 space-y-1 text-xs">
              <CheckLine name="Convex" check={health.convex} />
              <CheckLine name="Anthropic" check={health.anthropic} />
              <CheckLine name="OpenRouter" check={health.openrouter} />
            </ul>
          ) : null}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function CheckLine({ name, check }: { name: string; check: CheckResult }) {
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1.5">
        <span
          className={cn(
            "size-1.5 rounded-full",
            check.ok ? "bg-green-500" : "bg-red-500"
          )}
        />
        {name}
      </span>
      <span className="text-muted-foreground">
        {check.ok ? `${check.latencyMs}ms` : (check.error?.slice(0, 40) ?? "down")}
      </span>
    </li>
  );
}
