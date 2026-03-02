import { registerOTel } from "@vercel/otel";
import { LangfuseExporter } from "langfuse-vercel";

export function register() {
  registerOTel({
    serviceName: "eg-course-qa",
    traceExporter: new LangfuseExporter(),
  });

  if (process.env.NEXT_RUNTIME === "nodejs") {
    import("./sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    import("./sentry.edge.config");
  }
}

export const onRequestError = (...args: unknown[]) => {
  return import("@sentry/nextjs").then((Sentry) =>
    Sentry.captureRequestError(...(args as Parameters<typeof Sentry.captureRequestError>))
  );
};
