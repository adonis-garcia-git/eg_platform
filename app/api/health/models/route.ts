import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { MODELS } from "@/lib/constants";

export const runtime = "nodejs";
export const maxDuration = 30;

interface ModelCheck {
  ok: boolean;
  modelId: string;
  latencyMs: number;
  error?: string;
}

interface ModelsHealthResponse {
  ok: boolean;
  checkedAt: number;
  answer: ModelCheck;
  utility: ModelCheck;
  embedding: ModelCheck;
}

const CACHE_TTL_MS = 5 * 60_000; // 5 minutes — these calls cost real money
let cached: { at: number; payload: ModelsHealthResponse } | null = null;

async function timedCheck(
  modelId: string,
  fn: () => Promise<unknown>
): Promise<ModelCheck> {
  const start = Date.now();
  try {
    await fn();
    return { ok: true, modelId, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      modelId,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message.slice(0, 240) : String(err),
    };
  }
}

async function checkAnthropicModel(modelId: string): Promise<ModelCheck> {
  return timedCheck(modelId, async () => {
    await generateText({
      model: anthropic(modelId),
      prompt: "ok",
      maxOutputTokens: 1,
      temperature: 0,
    });
  });
}

async function checkEmbeddingModel(modelId: string): Promise<ModelCheck> {
  const key = process.env.OPENROUTER_API_KEY;
  return timedCheck(modelId, async () => {
    if (!key) throw new Error("OPENROUTER_API_KEY not set");
    const res = await fetch("https://openrouter.ai/api/v1/embeddings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        input: "health check",
        dimensions: 1536,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`OpenRouter ${res.status}: ${body.slice(0, 200)}`);
    }
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderHtml(payload: ModelsHealthResponse): string {
  const ageSec = Math.round((Date.now() - payload.checkedAt) / 1000);
  const overallPill = payload.ok
    ? `<span class="pill pill-green">All models OK</span>`
    : `<span class="pill pill-red">One or more models down</span>`;

  function card(role: string, check: ModelCheck): string {
    const statusPill = check.ok
      ? `<span class="pill pill-green">OK</span>`
      : `<span class="pill pill-red">FAIL</span>`;
    const errBlock = check.error
      ? `<div class="error">
          <div class="error-label">Error</div>
          <pre>${escapeHtml(check.error)}</pre>
          <div class="hint">${
            check.error.toLowerCase().includes("not_found") ||
            check.error.toLowerCase().includes("not found") ||
            check.error.toLowerCase().includes("404") ||
            check.error.toLowerCase().includes("model:")
              ? "This model ID was rejected by the provider — likely retired or misspelled. Open <a href=\"/admin/settings\">/admin/settings</a> → Models and paste a current model ID, or revert the field blank to use the platform default."
              : "Check the provider's status page; if it's a key issue, see <a href=\"/api/health\">/api/health</a> for top-level dependency status."
          }</div>
        </div>`
      : "";
    return `
      <section class="card ${check.ok ? "ok" : "fail"}">
        <header>
          <h2>${escapeHtml(role)}</h2>
          ${statusPill}
        </header>
        <dl>
          <div><dt>Model ID</dt><dd><code>${escapeHtml(check.modelId)}</code></dd></div>
          <div><dt>Latency</dt><dd>${check.latencyMs} ms</dd></div>
        </dl>
        ${errBlock}
      </section>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Model Health · EG Platform</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  :root {
    color-scheme: light dark;
    --bg: #fafaf9; --fg: #18181b; --muted: #71717a;
    --card: #ffffff; --border: #e4e4e7;
    --green: #16a34a; --red: #dc2626;
    --green-bg: #dcfce7; --red-bg: #fee2e2;
    --code-bg: #f4f4f5;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #09090b; --fg: #fafafa; --muted: #a1a1aa;
      --card: #18181b; --border: #27272a;
      --green-bg: #052e16; --red-bg: #450a0a;
      --code-bg: #27272a;
    }
  }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif;
    background: var(--bg); color: var(--fg);
    margin: 0; padding: 2rem 1.25rem; line-height: 1.5;
  }
  main { max-width: 760px; margin: 0 auto; }
  h1 { font-size: 1.5rem; margin: 0 0 0.25rem; }
  .sub { color: var(--muted); font-size: 0.875rem; margin: 0 0 1.5rem; display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
  .pill { display: inline-block; padding: 0.15rem 0.6rem; border-radius: 999px; font-size: 0.75rem; font-weight: 600; }
  .pill-green { background: var(--green-bg); color: var(--green); }
  .pill-red { background: var(--red-bg); color: var(--red); }
  button {
    font: inherit; border: 1px solid var(--border); background: var(--card);
    color: var(--fg); padding: 0.35rem 0.75rem; border-radius: 0.375rem;
    cursor: pointer;
  }
  button:hover { border-color: var(--muted); }
  button.ghost { background: transparent; color: var(--muted); }
  button.ghost:hover { color: var(--fg); }
  .card {
    background: var(--card); border: 1px solid var(--border);
    border-radius: 0.625rem; padding: 1rem 1.25rem; margin-bottom: 1rem;
  }
  .card header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
  .card h2 { margin: 0; font-size: 1rem; font-weight: 600; }
  dl { margin: 0; display: grid; grid-template-columns: max-content 1fr; gap: 0.25rem 1rem; }
  dl > div { display: contents; }
  dt { color: var(--muted); font-size: 0.875rem; }
  dd { margin: 0; font-size: 0.875rem; }
  code { background: var(--code-bg); padding: 0.125rem 0.375rem; border-radius: 0.25rem; font-size: 0.8125rem; }
  .error { margin-top: 0.75rem; padding: 0.625rem 0.75rem; background: var(--red-bg); border-radius: 0.375rem; }
  .error-label { font-size: 0.75rem; font-weight: 600; color: var(--red); margin-bottom: 0.25rem; }
  .error pre { margin: 0 0 0.5rem; font-size: 0.75rem; white-space: pre-wrap; word-break: break-all; }
  .error .hint { font-size: 0.8125rem; color: var(--fg); }
  .error a { color: var(--red); }
  .footer { margin-top: 2rem; color: var(--muted); font-size: 0.75rem; }
  .footer a { color: var(--muted); }
</style>
</head>
<body>
<main>
  <h1>Model health</h1>
  <p class="sub">
    ${overallPill}
    <span>Checked ${ageSec}s ago · cached up to 5 min</span>
    <button onclick="location.search='?force=1'">Re-check now</button>
    <button onclick="location.reload()" class="ghost">Refresh page (cached)</button>
  </p>

  ${card("Answer model (Claude Sonnet)", payload.answer)}
  ${card("Utility model (Claude Haiku)", payload.utility)}
  ${card("Embedding model (Qwen3)", payload.embedding)}

  <div class="footer">
    <p>This page hits each model with a tiny live request to confirm it's reachable. Results are cached for 5 minutes — refresh to force a re-check.</p>
    <p>For raw JSON, request this URL with <code>Accept: application/json</code> or hit <code>/api/health/models</code> from a script.</p>
    <p>Top-level dependency status: <a href="/api/health">/api/health</a> · Settings: <a href="/admin/settings">/admin/settings</a></p>
  </div>
</main>
</body>
</html>`;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const force =
    url.searchParams.get("force") === "1" ||
    url.searchParams.get("refresh") === "1";

  if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return respond(req, cached.payload);
  }

  // Resolve effective model IDs: course-configured > platform default
  let answerModelId: string = MODELS.answer;
  let utilityModelId: string = MODELS.utility;
  try {
    const url = process.env.NEXT_PUBLIC_CONVEX_URL;
    if (url) {
      const client = new ConvexHttpClient(url);
      const course = await client.query(api.courses.getActive, {});
      if (course?.settings?.answerModel) answerModelId = course.settings.answerModel;
      if (course?.settings?.utilityModel) utilityModelId = course.settings.utilityModel;
    }
  } catch {
    // Fall back to platform defaults if Convex is unreachable
  }

  const [answer, utility, embedding] = await Promise.all([
    checkAnthropicModel(answerModelId),
    checkAnthropicModel(utilityModelId),
    checkEmbeddingModel(MODELS.embedding),
  ]);

  const payload: ModelsHealthResponse = {
    ok: answer.ok && utility.ok && embedding.ok,
    checkedAt: Date.now(),
    answer,
    utility,
    embedding,
  };

  cached = { at: Date.now(), payload };

  return respond(req, payload);
}

function respond(req: Request, payload: ModelsHealthResponse): Response {
  const accept = req.headers.get("accept") ?? "";
  const wantsHtml =
    accept.includes("text/html") && !accept.includes("application/json");
  const status = payload.ok ? 200 : 503;

  if (wantsHtml) {
    return new Response(renderHtml(payload), {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  return Response.json(payload, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
