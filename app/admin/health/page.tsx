"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Status = "healthy" | "degraded" | "down";

interface ServiceCard {
  name: string;
  role: string;
  status: Status;
  latencyMs: number;
  error?: string;
}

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
  clerk: CheckResult;
}

function toStatus(c: CheckResult): Status {
  if (c.ok) return "healthy";
  return c.error?.includes("not set") ? "down" : "degraded";
}

const STATUS_COLORS: Record<Status, { dot: string; bg: string; text: string }> =
  {
    healthy: {
      dot: "#22C55E",
      bg: "light-dark(#F0FDF4, color-mix(in srgb, #22C55E 12%, transparent))",
      text: "light-dark(#15803D, #4ADE80)",
    },
    degraded: {
      dot: "#F59E0B",
      bg: "light-dark(#FFFBEB, color-mix(in srgb, #F59E0B 12%, transparent))",
      text: "light-dark(#B45309, #FBBF24)",
    },
    down: {
      dot: "#DC2626",
      bg: "light-dark(#FFF1F2, color-mix(in srgb, #F43F5E 12%, transparent))",
      text: "light-dark(#BE123C, #FB7185)",
    },
  };

export default function HealthPage() {
  const [data, setData] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const json = (await res.json()) as HealthResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const services: ServiceCard[] | null = data
    ? [
        {
          name: "Claude Sonnet 4.6",
          role: "Answer generation",
          status: toStatus(data.anthropic),
          latencyMs: data.anthropic.latencyMs,
          error: data.anthropic.error,
        },
        {
          name: "Claude Haiku 4.5",
          role: "Query expansion · Reranking",
          status: toStatus(data.anthropic),
          latencyMs: data.anthropic.latencyMs,
          error: data.anthropic.error,
        },
        {
          name: "Qwen3-Embedding-8B",
          role: "Vector embeddings (OpenRouter)",
          status: toStatus(data.openrouter),
          latencyMs: data.openrouter.latencyMs,
          error: data.openrouter.error,
        },
        {
          name: "Convex Database",
          role: "Document store + vector search",
          status: toStatus(data.convex),
          latencyMs: data.convex.latencyMs,
          error: data.convex.error,
        },
        {
          name: "Clerk Auth",
          role: "Admin authentication",
          status: toStatus(data.clerk),
          latencyMs: data.clerk.latencyMs,
          error: data.clerk.error,
        },
        {
          name: "OpenRouter API",
          role: "Model routing",
          status: toStatus(data.openrouter),
          latencyMs: data.openrouter.latencyMs,
          error: data.openrouter.error,
        },
      ]
    : null;

  const allOk = data?.ok ?? false;
  const degradedCount =
    services?.filter((s) => s.status !== "healthy").length ?? 0;

  return (
    <div className="min-h-screen bg-secondary">
      <AdminHeader
        title="System health"
        subtitle="Live status of every service Eggbert depends on"
        actions={
          <button
            onClick={refresh}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-foreground disabled:opacity-50"
          >
            <RefreshCw
              size={14}
              className={loading ? "animate-spin" : undefined}
            />
            {loading ? "Checking…" : "Refresh"}
          </button>
        }
      />

      <div className="flex flex-col gap-6 p-8">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
            {error}
          </div>
        )}

        {loading && !services ? (
          <Skeleton className="h-[88px] w-full rounded-2xl" />
        ) : (
          <div
            className={cn(
              "flex items-center gap-4 rounded-2xl border-2 px-6 py-5",
              allOk
                ? "border-green-300 bg-green-50 dark:border-green-500/30 dark:bg-green-500/10"
                : "border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10"
            )}
          >
            <div
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full",
                allOk ? "bg-green-500" : "bg-amber-500"
              )}
            >
              {allOk ? (
                <CheckCircle2 size={20} className="text-white" />
              ) : (
                <AlertCircle size={20} className="text-white" />
              )}
            </div>
            <div>
              <div className="text-[15px] font-bold text-foreground">
                {allOk
                  ? "All systems operational"
                  : `${degradedCount} service${degradedCount === 1 ? "" : "s"} degraded`}
              </div>
              <div className="text-[13px] text-muted-foreground">
                {data
                  ? `Last checked ${new Date(data.checkedAt).toLocaleTimeString()}`
                  : "Checking…"}
              </div>
            </div>
          </div>
        )}

        {loading && !services ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[112px] rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {services?.map((s, i) => {
              const c = STATUS_COLORS[s.status];
              return (
                <div
                  key={i}
                  className="rounded-xl border border-border bg-card p-5"
                >
                  <div className="mb-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-foreground">
                        {s.name}
                      </div>
                      <div className="mt-0.5 text-[13px] text-muted-foreground">
                        {s.role}
                      </div>
                    </div>
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{ background: c.bg, color: c.text }}
                    >
                      <span
                        className="h-[6px] w-[6px] rounded-full"
                        style={{ background: c.dot }}
                      />
                      {s.status === "healthy"
                        ? "Healthy"
                        : s.status === "degraded"
                          ? "Degraded"
                          : "Down"}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-[13px]">
                    <div className="flex items-center gap-1.5">
                      <Activity
                        size={13}
                        className="text-muted-foreground"
                      />
                      <span className="font-mono text-muted-foreground">
                        {s.latencyMs > 0 ? `${s.latencyMs} ms` : "—"}
                      </span>
                    </div>
                    {s.error && (
                      <div className="truncate text-[12px] text-red-600 dark:text-red-400">
                        {s.error}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
