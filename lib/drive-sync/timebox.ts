/**
 * Timeboxed fetch: hard 20s cap per attempt with one retry on network
 * failure, timeout, or 5xx. Every external call in the Drive sync path must
 * go through this — plain fetch can hang indefinitely on dropped
 * connections.
 */

const DEFAULT_TIMEOUT_MS = 20_000;

export async function timeboxedFetch(
  url: string,
  init: RequestInit = {},
  opts: { timeoutMs?: number; retries?: number } = {}
): Promise<Response> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retries = opts.retries ?? 1;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (res.status >= 500 && attempt < retries) {
        lastError = new Error(`HTTP ${res.status} from ${new URL(url).host}`);
        continue;
      }
      return res;
    } catch (err) {
      lastError =
        err instanceof Error && err.name === "AbortError"
          ? new Error(`Request to ${new URL(url).host} timed out after ${timeoutMs}ms`)
          : err;
      if (attempt >= retries) break;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * timeboxedFetch only bounds the time to response headers; a stalled body
 * stream would still hang. Use this to bound full-body reads (downloads).
 */
export async function timeboxedArrayBuffer(
  res: Response,
  timeoutMs = 60_000
): Promise<ArrayBuffer> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      res.arrayBuffer(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Response body read timed out after ${timeoutMs}ms`)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
