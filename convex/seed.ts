import { mutation } from "./_generated/server";

export const seedCourse = mutation({
  args: {},
  handler: async (ctx) => {
    // Check if a course already exists
    const existing = await ctx.db
      .query("courses")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .first();

    if (existing) {
      return { status: "skipped", courseId: existing._id, message: "Active course already exists" };
    }

    const now = Date.now();
    const courseId = await ctx.db.insert("courses", {
      name: "Introduction to Engineering & Design",
      code: "EG 1003",
      semester: "Spring 2026",
      isActive: true,
      settings: {
        maxQueriesPerDay: 50,
        systemPrompt: "",
        topK: 8,
        similarityThreshold: 0.4,
        embeddingModel: "qwen3-embedding-8b",
        embeddingDimensions: 1536,
      },
      createdAt: now,
      updatedAt: now,
    });

    return { status: "created", courseId, message: "Course seeded successfully" };
  },
});
