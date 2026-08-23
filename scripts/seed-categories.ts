/**
 * Seeds the standard set of document categories for a course.
 *
 * Run:
 *   npx tsx scripts/seed-categories.ts --course <courseId>
 *
 * Required env vars:
 *   CONVEX_URL          (or NEXT_PUBLIC_CONVEX_URL)
 *   INGEST_SECRET       must match the value set on the Convex deployment
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";

const CATEGORIES: Array<{ name: string; accent: string }> = [
  { name: "Syllabus & Policies", accent: "#57068C" }, // NYU violet
  { name: "Lectures", accent: "#00B8A2" }, // teal
  { name: "Recitations", accent: "#3B82F6" }, // blue
  { name: "Labs", accent: "#F59E0B" }, // amber
  { name: "Skills Workshops", accent: "#EC4899" }, // pink
  { name: "Prototyping & Tools", accent: "#10B981" }, // green
  { name: "SLDP", accent: "#6366F1" }, // indigo
  { name: "Rubrics", accent: "#EF4444" }, // red
  { name: "Writing Resources", accent: "#64748B" }, // slate
  { name: "Archives", accent: "#F97316" }, // orange
];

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
        "Usage: npx tsx scripts/seed-categories.ts --course <courseId>"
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

  const res = await convex.mutation(api.documentCategories.seedBulk, {
    ingestSecret,
    courseId: courseId as Id<"courses">,
    categories: CATEGORIES,
  });

  console.log(
    `Seeded categories for ${courseId}: added ${res.added}, skipped ${res.skipped} (already existed).`
  );
  for (const c of CATEGORIES) {
    console.log(`  ${c.accent}  ${c.name}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
