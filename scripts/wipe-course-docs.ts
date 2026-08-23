/**
 * Deletes every document (and its chunks + storage blobs) for a given course,
 * by repeatedly calling the paginated `documents.wipeBatchForCourse` mutation
 * until it reports done.
 *
 * Run:
 *   npx tsx scripts/wipe-course-docs.ts --course <courseId>
 *
 * Required env vars:
 *   CONVEX_URL          (or NEXT_PUBLIC_CONVEX_URL)
 *   INGEST_SECRET       must match the value set on the Convex deployment
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";

function requireEnv(name: string, fallback?: string): string {
  const v = process.env[name] ?? (fallback ? process.env[fallback] : undefined);
  if (!v) {
    console.error(
      `Missing required env var: ${name}${fallback ? ` (or ${fallback})` : ""}`
    );
    process.exit(1);
  }
  return v;
}

function parseArgs(): { courseId: string } {
  const argv = process.argv.slice(2);
  let courseId = "";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--course") courseId = argv[++i];
    else if (a === "--help" || a === "-h") {
      console.log(
        "Usage: npx tsx scripts/wipe-course-docs.ts --course <courseId>"
      );
      process.exit(0);
    } else {
      console.error(`Unknown arg: ${a}`);
      process.exit(1);
    }
  }
  if (!courseId) {
    console.error("Missing required --course <courseId>");
    process.exit(1);
  }
  return { courseId };
}

async function main() {
  const { courseId } = parseArgs();
  const convexUrl = requireEnv("CONVEX_URL", "NEXT_PUBLIC_CONVEX_URL");
  const ingestSecret = requireEnv("INGEST_SECRET");
  const convex = new ConvexHttpClient(convexUrl);

  let totalRemoved = 0;
  let pass = 0;
  while (true) {
    pass++;
    const res = await convex.mutation(api.documents.wipeBatchForCourse, {
      ingestSecret,
      courseId: courseId as Id<"courses">,
    });
    totalRemoved += res.removed;
    console.log(
      `Pass ${pass}: removed ${res.removed} (running total ${totalRemoved})`
    );
    if (res.done) break;
  }

  console.log(`\nDone. Removed ${totalRemoved} document(s) for course ${courseId}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
