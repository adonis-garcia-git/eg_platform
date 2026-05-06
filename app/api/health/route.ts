import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";

export const runtime = "nodejs";
export const maxDuration = 30;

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

const CACHE_TTL_MS = 30_000;
let cached: { at: number; payload: HealthResponse } | null = null;

async function timed<T>(
  fn: () => Promise<T>
): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await fn();
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function checkConvex(): Promise<CheckResult> {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) {
    return { ok: false, latencyMs: 0, error: "NEXT_PUBLIC_CONVEX_URL not set" };
  }
  return timed(async () => {
    const client = new ConvexHttpClient(url);
    await client.query(api.courses.getActive, {});
  });
}

async function checkAnthropic(): Promise<CheckResult> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return { ok: false, latencyMs: 0, error: "ANTHROPIC_API_KEY not set" };
  }
  return timed(async () => {
    const res = await fetch("https://api.anthropic.com/v1/models", {
      method: "GET",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Anthropic ${res.status}: ${body.slice(0, 200)}`);
    }
  });
}

async function checkClerk(): Promise<CheckResult> {
  const key = process.env.CLERK_SECRET_KEY;
  if (!key) {
    return { ok: false, latencyMs: 0, error: "CLERK_SECRET_KEY not set" };
  }
  return timed(async () => {
    const res = await fetch("https://api.clerk.com/v1/jwks", {
      method: "GET",
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Clerk ${res.status}: ${body.slice(0, 200)}`);
    }
  });
}

async function checkOpenRouter(): Promise<CheckResult> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    return { ok: false, latencyMs: 0, error: "OPENROUTER_API_KEY not set" };
  }
  return timed(async () => {
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      method: "GET",
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`OpenRouter ${res.status}: ${body.slice(0, 200)}`);
    }
  });
}

export async function GET() {
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return Response.json(cached.payload, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const [convex, anthropic, openrouter, clerk] = await Promise.all([
    checkConvex(),
    checkAnthropic(),
    checkOpenRouter(),
    checkClerk(),
  ]);

  const payload: HealthResponse = {
    ok: convex.ok && anthropic.ok && openrouter.ok && clerk.ok,
    checkedAt: Date.now(),
    convex,
    anthropic,
    openrouter,
    clerk,
  };

  cached = { at: Date.now(), payload };

  return Response.json(payload, {
    status: payload.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
