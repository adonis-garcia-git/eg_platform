import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { requireAdmin } from "./authHelpers";

// The eval suite is orchestrated by the Next.js route handler
// (app/api/eval/run) so it can reuse the exact production retrieval path
// (lib/rag/retriever). That server holds EVAL_SECRET, so the run/result
// writes are guarded by the same shared-secret pattern used for Drive
// ingestion (INGEST_SECRET) rather than per-user auth.
function assertEvalSecret(secret: string) {
  const expected = process.env.EVAL_SECRET;
  if (!expected) {
    throw new Error("EVAL_SECRET is not configured on the Convex deployment");
  }
  if (secret !== expected) {
    throw new Error("Invalid evalSecret");
  }
}

// ── Golden question CRUD (admin-gated) ─────────────────────

export const listGoldens = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("goldenQuestions")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});

export const createGolden = mutation({
  args: {
    courseId: v.id("courses"),
    question: v.string(),
    expectedDocumentTitles: v.array(v.string()),
    expectedChunkIds: v.optional(v.array(v.id("chunks"))),
    shouldBeAnswered: v.boolean(),
    minConfidence: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { clerkId } = await requireAdmin(ctx);
    const question = args.question.trim();
    if (!question) throw new Error("Question cannot be empty");
    const now = Date.now();
    return await ctx.db.insert("goldenQuestions", {
      courseId: args.courseId,
      question,
      expectedDocumentTitles: args.expectedDocumentTitles,
      expectedChunkIds: args.expectedChunkIds,
      shouldBeAnswered: args.shouldBeAnswered,
      minConfidence: args.minConfidence,
      notes: args.notes,
      createdBy: clerkId,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateGolden = mutation({
  args: {
    id: v.id("goldenQuestions"),
    question: v.optional(v.string()),
    expectedDocumentTitles: v.optional(v.array(v.string())),
    expectedChunkIds: v.optional(v.array(v.id("chunks"))),
    shouldBeAnswered: v.optional(v.boolean()),
    minConfidence: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { id, ...rest } = args;
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    for (const [k, val] of Object.entries(rest)) {
      if (val !== undefined) patch[k] = val;
    }
    await ctx.db.patch(id, patch);
  },
});

export const deleteGolden = mutation({
  args: { id: v.id("goldenQuestions") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.delete(args.id);
  },
});

/**
 * Bootstrap golden questions from real production traffic: take the highest
 * frequency clusters and seed one golden per canonical question. Expected
 * sources are left blank for an admin to fill in. Skips questions that are
 * already seeded (case-insensitive match).
 */
export const seedFromClusters = mutation({
  args: { courseId: v.id("courses"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { clerkId } = await requireAdmin(ctx);
    const limit = args.limit ?? 10;

    const existing = await ctx.db
      .query("goldenQuestions")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
    const seen = new Set(
      existing.map((g) => g.question.trim().toLowerCase())
    );

    const clusters = await ctx.db
      .query("queryClusters")
      .withIndex("by_course_count", (q) => q.eq("courseId", args.courseId))
      .order("desc")
      .take(limit * 2);

    const now = Date.now();
    let created = 0;
    for (const cluster of clusters) {
      if (created >= limit) break;
      const question = cluster.canonicalQuestion?.trim();
      if (!question) continue;
      if (seen.has(question.toLowerCase())) continue;
      seen.add(question.toLowerCase());
      await ctx.db.insert("goldenQuestions", {
        courseId: args.courseId,
        question,
        expectedDocumentTitles: [],
        shouldBeAnswered: true,
        notes: `Seeded from cluster "${cluster.label}" (${cluster.count} asks)`,
        createdBy: clerkId,
        createdAt: now,
        updatedAt: now,
      });
      created++;
    }
    return { created };
  },
});

// ── Run + result reads for the admin UI ────────────────────

export const listRuns = query({
  args: { courseId: v.id("courses"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("evalRuns")
      .withIndex("by_course_created", (q) => q.eq("courseId", args.courseId))
      .order("desc")
      .take(args.limit ?? 20);
  },
});

export const getRunResults = query({
  args: { runId: v.id("evalRuns") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const run = await ctx.db.get(args.runId);
    const results = await ctx.db
      .query("evalResults")
      .withIndex("by_run", (q) => q.eq("runId", args.runId))
      .collect();
    return { run, results };
  },
});

// ── Secret-guarded helpers used by the eval route handler ──

export const goldensForRun = query({
  args: { evalSecret: v.string(), courseId: v.id("courses") },
  handler: async (ctx, args) => {
    assertEvalSecret(args.evalSecret);
    return await ctx.db
      .query("goldenQuestions")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});

export const createRun = mutation({
  args: {
    evalSecret: v.string(),
    courseId: v.id("courses"),
    label: v.string(),
    promptVersion: v.string(),
    answerModel: v.string(),
    utilityModel: v.string(),
    topK: v.number(),
    similarityThreshold: v.number(),
    embeddingModel: v.string(),
    questionCount: v.number(),
    triggeredBy: v.string(),
  },
  handler: async (ctx, args) => {
    assertEvalSecret(args.evalSecret);
    const { evalSecret: _s, ...rest } = args;
    return await ctx.db.insert("evalRuns", {
      ...rest,
      status: "running",
      passCount: 0,
      createdAt: Date.now(),
    });
  },
});

export const writeResult = mutation({
  args: {
    evalSecret: v.string(),
    runId: v.id("evalRuns"),
    goldenQuestionId: v.id("goldenQuestions"),
    courseId: v.id("courses"),
    question: v.string(),
    actualChunkIds: v.array(v.id("chunks")),
    actualDocumentTitles: v.array(v.string()),
    actualConfidence: v.number(),
    wasAnswered: v.boolean(),
    recallAtK: v.number(),
    mrr: v.number(),
    faithfulnessScore: v.number(),
    passed: v.boolean(),
    failReason: v.optional(v.string()),
    answerPreview: v.optional(v.string()),
    latencyMs: v.number(),
  },
  handler: async (ctx, args) => {
    assertEvalSecret(args.evalSecret);
    const { evalSecret: _s, ...rest } = args;
    await ctx.db.insert("evalResults", { ...rest, createdAt: Date.now() });
  },
});

export const finalizeRun = mutation({
  args: {
    evalSecret: v.string(),
    runId: v.id("evalRuns"),
    status: v.union(v.literal("complete"), v.literal("error")),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertEvalSecret(args.evalSecret);
    const results = await ctx.db
      .query("evalResults")
      .withIndex("by_run", (q) => q.eq("runId", args.runId))
      .collect();

    // Average a metric, ignoring negative sentinels (-1 = "not applicable",
    // e.g. retrieval metrics for a golden with no expected sources).
    const avg = (sel: (r: (typeof results)[number]) => number) => {
      const vals = results.map(sel).filter((x) => x >= 0);
      return vals.length > 0
        ? vals.reduce((s, x) => s + x, 0) / vals.length
        : 0;
    };

    await ctx.db.patch(args.runId, {
      status: args.status,
      errorMessage: args.errorMessage,
      passCount: results.filter((r) => r.passed).length,
      avgRecall: avg((r) => r.recallAtK),
      avgMrr: avg((r) => r.mrr),
      avgFaithfulness: avg((r) => r.faithfulnessScore),
      avgLatencyMs: avg((r) => r.latencyMs),
    });
  },
});
