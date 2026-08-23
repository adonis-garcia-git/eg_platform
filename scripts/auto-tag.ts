/**
 * Auto-tags every document in a course with one of the standard categories.
 * Pattern rules run first; anything still untagged is sent to Claude Haiku
 * via a Convex action (the LLM call uses ANTHROPIC_API_KEY on the deployment,
 * not your local env).
 *
 * Run:
 *   npx tsx scripts/auto-tag.ts --course <courseId> [--no-llm] [--retag-all]
 *
 * Flags:
 *   --no-llm      Skip the Haiku fallback. Untagged docs stay untagged.
 *   --retag-all   Re-classify every doc, even those already tagged.
 *                 Default: only re-tag docs whose category is currently empty.
 *
 * Required env vars:
 *   CONVEX_URL          (or NEXT_PUBLIC_CONVEX_URL)
 *   INGEST_SECRET       must match the value set on the Convex deployment
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  matchCategoryByPattern,
  KNOWN_CATEGORIES,
} from "../lib/auto-tag-rules";

interface CliArgs {
  courseId: string;
  llm: boolean;
  retagAll: boolean;
}

function parseArgs(): CliArgs {
  const argv = process.argv.slice(2);
  const out: CliArgs = { courseId: "", llm: true, retagAll: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--course") out.courseId = argv[++i];
    else if (a === "--no-llm") out.llm = false;
    else if (a === "--retag-all") out.retagAll = true;
    else if (a === "--help" || a === "-h") {
      console.log(
        "Usage: npx tsx scripts/auto-tag.ts --course <courseId> [--no-llm] [--retag-all]"
      );
      process.exit(0);
    } else {
      console.error(`Unknown arg: ${a}`);
      process.exit(1);
    }
  }
  if (!out.courseId) {
    console.error("Missing required --course <courseId>");
    process.exit(1);
  }
  return out;
}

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

async function main() {
  const args = parseArgs();
  const convexUrl = requireEnv("CONVEX_URL", "NEXT_PUBLIC_CONVEX_URL");
  const ingestSecret = requireEnv("INGEST_SECRET");
  const convex = new ConvexHttpClient(convexUrl);

  const docs = await convex.query(api.documents.list, {
    courseId: args.courseId as Id<"courses">,
  });

  console.log(`Loaded ${docs.length} documents for course ${args.courseId}.`);

  // Decide which docs to (re)classify
  const targets = args.retagAll
    ? docs
    : docs.filter((d) => !d.category || d.category.trim() === "");
  console.log(
    `Will classify ${targets.length} doc(s) (${docs.length - targets.length} already tagged, skipped).`
  );

  if (targets.length === 0) {
    console.log("Nothing to do.");
    return;
  }

  // Pattern pass
  const assignments: Array<{ documentId: Id<"documents">; category: string }> =
    [];
  const unmatched: typeof targets = [];

  for (const doc of targets) {
    const cat = matchCategoryByPattern({
      title: doc.title,
      fileName: doc.fileName,
      originalFileName: doc.originalFileName,
    });
    if (cat) {
      assignments.push({ documentId: doc._id, category: cat });
    } else {
      unmatched.push(doc);
    }
  }

  console.log(
    `Pattern pass: matched ${assignments.length}, unmatched ${unmatched.length}.`
  );

  // LLM fallback for unmatched
  if (args.llm && unmatched.length > 0) {
    console.log(`Sending ${unmatched.length} unmatched doc(s) to Haiku…`);
    const llmInputs = unmatched.map((d) => ({
      documentId: d._id,
      title: d.title,
      snippet: d.extractedTextPreview ?? undefined,
    }));
    const llmResults = await convex.action(
      api.documents.classifyUncategorized,
      {
        ingestSecret,
        documents: llmInputs,
        categories: KNOWN_CATEGORIES as unknown as string[],
      }
    );

    let llmMatched = 0;
    for (const r of llmResults) {
      if (r.category) {
        assignments.push({
          documentId: r.documentId as Id<"documents">,
          category: r.category,
        });
        llmMatched++;
      }
    }
    console.log(
      `LLM pass: matched ${llmMatched}, still unmatched ${llmResults.length - llmMatched}.`
    );
  } else if (unmatched.length > 0) {
    console.log(
      `(${unmatched.length} doc(s) left untagged because --no-llm was passed.)`
    );
  }

  if (assignments.length === 0) {
    console.log("No assignments to apply.");
    return;
  }

  // Apply in chunks to stay under Convex byte-read limits
  const CHUNK = 50;
  let applied = 0;
  for (let i = 0; i < assignments.length; i += CHUNK) {
    const batch = assignments.slice(i, i + CHUNK);
    const res = await convex.mutation(api.documents.setCategoriesBulk, {
      ingestSecret,
      assignments: batch,
    });
    applied += res.updated;
  }
  console.log(`\nApplied ${applied} category assignment(s).`);

  // Summary by category
  const counts = new Map<string, number>();
  for (const a of assignments) {
    counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
  }
  console.log("\nDistribution:");
  for (const [cat, n] of [...counts.entries()].sort(
    (a, b) => b[1] - a[1]
  )) {
    console.log(`  ${n.toString().padStart(3)} ${cat}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
