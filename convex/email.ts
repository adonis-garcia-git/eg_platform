"use node";

import { internalAction, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { Resend } from "resend";

// ── Daily Digest ──────────────────────────────────────────────────

export const sendDailyDigest = internalAction({
  args: {},
  handler: async (ctx) => {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.warn("RESEND_API_KEY not set, skipping daily digest");
      return;
    }

    const resend = new Resend(apiKey);
    const courses = await ctx.runQuery(internal.courses.getActiveCourses);
    const admins = await ctx.runQuery(internal.email.getAdminUsers);

    if (admins.length === 0) return;

    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const yesterday = now - oneDayMs;

    for (const course of courses) {
      // Gather daily stats
      const clusters = await ctx.runQuery(
        internal.clustering.getClustersForCourse,
        { courseId: course._id }
      );

      const yesterdayCount = clusters.reduce(
        (sum, c) => sum + (c.last24hCount ?? 0),
        0
      );
      const totalCount = clusters.reduce((sum, c) => sum + c.count, 0);

      const unanswered = clusters
        .filter((c) => c.unansweredCount > 0)
        .sort((a, b) => b.unansweredCount - a.unansweredCount)
        .slice(0, 3);

      const trending = clusters
        .filter(
          (c) =>
            (c.last24hCount ?? 0) >= 3 &&
            (c.last24hCount ?? 0) > 2 * (c.count / 7)
        )
        .slice(0, 5);

      const dateStr = new Date(now).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });

      const html = buildDailyEmailHtml({
        courseName: course.name,
        courseCode: course.code,
        date: dateStr,
        yesterdayCount,
        totalCount,
        unanswered: unanswered.map((c) => ({
          question: c.canonicalQuestion,
          count: c.unansweredCount,
        })),
        trending: trending.map((c) => ({
          label: c.label,
          last24h: c.last24hCount ?? 0,
        })),
      });

      const toEmails = admins.map((a) => a.email);

      await resend.emails.send({
        from: "EG Platform <noreply@updates.eg-platform.com>",
        to: toEmails,
        subject: `[EG Platform] Daily Summary — ${dateStr}`,
        html,
      });
    }
  },
});

// ── Weekly Digest ─────────────────────────────────────────────────

export const sendWeeklyDigest = internalAction({
  args: {},
  handler: async (ctx) => {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.warn("RESEND_API_KEY not set, skipping weekly digest");
      return;
    }

    const resend = new Resend(apiKey);
    const courses = await ctx.runQuery(internal.courses.getActiveCourses);
    const admins = await ctx.runQuery(internal.email.getAdminUsers);

    if (admins.length === 0) return;

    for (const course of courses) {
      const clusters = await ctx.runQuery(
        internal.clustering.getClustersForCourse,
        { courseId: course._id }
      );

      const totalQueries = clusters.reduce((sum, c) => sum + c.count, 0);
      const answeredTotal = clusters.reduce(
        (sum, c) => sum + c.answeredCount,
        0
      );
      const answerRate =
        totalQueries > 0
          ? Math.round((answeredTotal / totalQueries) * 100)
          : 0;

      const topQuestions = [...clusters]
        .sort((a, b) => b.count - a.count)
        .slice(0, 10)
        .map((c) => ({ question: c.canonicalQuestion, count: c.count }));

      const topUnanswered = clusters
        .filter((c) => c.unansweredCount > 0)
        .sort((a, b) => b.unansweredCount - a.unansweredCount)
        .slice(0, 5)
        .map((c) => ({
          question: c.canonicalQuestion,
          count: c.unansweredCount,
        }));

      const coverageGaps = clusters
        .filter((c) => c.avgConfidence < 0.6 && c.count > 5)
        .sort((a, b) => a.avgConfidence - b.avgConfidence)
        .slice(0, 5)
        .map((c) => ({
          question: c.canonicalQuestion,
          confidence: Math.round(c.avgConfidence * 100),
          count: c.count,
        }));

      const feedbackStats = await ctx.runQuery(
        internal.email.getFeedbackForCourse,
        { courseId: course._id }
      );

      const dateStr = new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });

      const html = buildWeeklyEmailHtml({
        courseName: course.name,
        courseCode: course.code,
        date: dateStr,
        totalQueries,
        answerRate,
        topQuestions,
        topUnanswered,
        coverageGaps,
        satisfactionPercent: feedbackStats.satisfactionPercent,
      });

      const toEmails = admins.map((a) => a.email);

      await resend.emails.send({
        from: "EG Platform <noreply@updates.eg-platform.com>",
        to: toEmails,
        subject: `[EG Platform] Weekly Report — Week of ${dateStr}`,
        html,
      });
    }
  },
});

// ── Internal queries used by email ────────────────────────────────

export const getAdminUsers = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .collect();
  },
});

export const getFeedbackForCourse = internalQuery({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    const positives = await ctx.db
      .query("feedback")
      .withIndex("by_course_vote", (q) =>
        q.eq("courseId", args.courseId).eq("vote", "up")
      )
      .collect();
    const negatives = await ctx.db
      .query("feedback")
      .withIndex("by_course_vote", (q) =>
        q.eq("courseId", args.courseId).eq("vote", "down")
      )
      .collect();
    const total = positives.length + negatives.length;
    return {
      positive: positives.length,
      negative: negatives.length,
      total,
      satisfactionPercent:
        total > 0 ? Math.round((positives.length / total) * 100) : 0,
    };
  },
});

// ── Email HTML builders ───────────────────────────────────────────

function buildDailyEmailHtml(data: {
  courseName: string;
  courseCode: string;
  date: string;
  yesterdayCount: number;
  totalCount: number;
  unanswered: { question: string; count: number }[];
  trending: { label: string; last24h: number }[];
}): string {
  const unansweredRows = data.unanswered
    .map(
      (u) =>
        `<tr><td style="padding:8px;border-bottom:1px solid #eee">${escapeHtml(u.question)}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${u.count}</td></tr>`
    )
    .join("");

  const trendingRows = data.trending
    .map(
      (t) =>
        `<tr><td style="padding:8px;border-bottom:1px solid #eee">${escapeHtml(t.label)}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${t.last24h}</td></tr>`
    )
    .join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="font-family:Inter,sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#333">
<div style="background:#57068C;padding:20px;border-radius:8px 8px 0 0">
  <h1 style="color:#fff;margin:0;font-size:20px">EG Platform — Daily Summary</h1>
  <p style="color:#EEE6F3;margin:4px 0 0;font-size:14px">${escapeHtml(data.courseName)} (${escapeHtml(data.courseCode)}) — ${escapeHtml(data.date)}</p>
</div>
<div style="border:1px solid #e5e7eb;border-top:none;padding:20px;border-radius:0 0 8px 8px">
  <h2 style="font-size:16px;margin:0 0 12px">Overview</h2>
  <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
    <tr><td style="padding:8px;font-weight:600">Queries yesterday</td><td style="padding:8px;text-align:right">${data.yesterdayCount}</td></tr>
    <tr><td style="padding:8px;font-weight:600">Total queries (all time)</td><td style="padding:8px;text-align:right">${data.totalCount}</td></tr>
  </table>
  ${
    data.unanswered.length > 0
      ? `<h2 style="font-size:16px;margin:0 0 12px">Top Unanswered</h2>
  <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
    <tr><th style="padding:8px;text-align:left;border-bottom:2px solid #57068C">Question</th><th style="padding:8px;text-align:center;border-bottom:2px solid #57068C">Count</th></tr>
    ${unansweredRows}
  </table>`
      : ""
  }
  ${
    data.trending.length > 0
      ? `<h2 style="font-size:16px;margin:0 0 12px">Trending Topics</h2>
  <table style="width:100%;border-collapse:collapse">
    <tr><th style="padding:8px;text-align:left;border-bottom:2px solid #57068C">Topic</th><th style="padding:8px;text-align:center;border-bottom:2px solid #57068C">Last 24h</th></tr>
    ${trendingRows}
  </table>`
      : ""
  }
</div>
<p style="color:#999;font-size:12px;margin-top:16px;text-align:center">Sent by EG Course Q&A Platform</p>
</body></html>`;
}

function buildWeeklyEmailHtml(data: {
  courseName: string;
  courseCode: string;
  date: string;
  totalQueries: number;
  answerRate: number;
  topQuestions: { question: string; count: number }[];
  topUnanswered: { question: string; count: number }[];
  coverageGaps: { question: string; confidence: number; count: number }[];
  satisfactionPercent: number;
}): string {
  const topRows = data.topQuestions
    .map(
      (q, i) =>
        `<tr><td style="padding:8px;border-bottom:1px solid #eee">${i + 1}.</td><td style="padding:8px;border-bottom:1px solid #eee">${escapeHtml(q.question)}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${q.count}</td></tr>`
    )
    .join("");

  const unansweredRows = data.topUnanswered
    .map(
      (q) =>
        `<tr><td style="padding:8px;border-bottom:1px solid #eee">${escapeHtml(q.question)}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${q.count}</td></tr>`
    )
    .join("");

  const gapRows = data.coverageGaps
    .map(
      (g) =>
        `<tr><td style="padding:8px;border-bottom:1px solid #eee">${escapeHtml(g.question)}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${g.confidence}%</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${g.count}</td></tr>`
    )
    .join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="font-family:Inter,sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#333">
<div style="background:#57068C;padding:20px;border-radius:8px 8px 0 0">
  <h1 style="color:#fff;margin:0;font-size:20px">EG Platform — Weekly Report</h1>
  <p style="color:#EEE6F3;margin:4px 0 0;font-size:14px">${escapeHtml(data.courseName)} (${escapeHtml(data.courseCode)}) — Week of ${escapeHtml(data.date)}</p>
</div>
<div style="border:1px solid #e5e7eb;border-top:none;padding:20px;border-radius:0 0 8px 8px">
  <h2 style="font-size:16px;margin:0 0 12px">Key Metrics</h2>
  <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
    <tr><td style="padding:8px;font-weight:600">Total queries</td><td style="padding:8px;text-align:right">${data.totalQueries}</td></tr>
    <tr><td style="padding:8px;font-weight:600">Answer rate</td><td style="padding:8px;text-align:right">${data.answerRate}%</td></tr>
    <tr><td style="padding:8px;font-weight:600">Satisfaction</td><td style="padding:8px;text-align:right">${data.satisfactionPercent}%</td></tr>
  </table>
  ${
    data.topQuestions.length > 0
      ? `<h2 style="font-size:16px;margin:0 0 12px">Top 10 Questions</h2>
  <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
    <tr><th style="padding:8px;text-align:left;border-bottom:2px solid #57068C">#</th><th style="padding:8px;text-align:left;border-bottom:2px solid #57068C">Question</th><th style="padding:8px;text-align:center;border-bottom:2px solid #57068C">Count</th></tr>
    ${topRows}
  </table>`
      : ""
  }
  ${
    data.topUnanswered.length > 0
      ? `<h2 style="font-size:16px;margin:0 0 12px">Top Unanswered</h2>
  <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
    <tr><th style="padding:8px;text-align:left;border-bottom:2px solid #57068C">Question</th><th style="padding:8px;text-align:center;border-bottom:2px solid #57068C">Count</th></tr>
    ${unansweredRows}
  </table>`
      : ""
  }
  ${
    data.coverageGaps.length > 0
      ? `<h2 style="font-size:16px;margin:0 0 12px">Coverage Gaps</h2>
  <p style="font-size:13px;color:#666;margin-bottom:8px">Clusters with low confidence (&lt;60%) and high volume.</p>
  <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
    <tr><th style="padding:8px;text-align:left;border-bottom:2px solid #57068C">Question</th><th style="padding:8px;text-align:center;border-bottom:2px solid #57068C">Confidence</th><th style="padding:8px;text-align:center;border-bottom:2px solid #57068C">Count</th></tr>
    ${gapRows}
  </table>`
      : ""
  }
  <h2 style="font-size:16px;margin:0 0 12px">Recommended Actions</h2>
  <ul style="padding-left:20px;margin:0">
    ${data.topUnanswered.length > 0 ? `<li style="margin-bottom:4px">Upload documents covering the top unanswered questions</li>` : ""}
    ${data.coverageGaps.length > 0 ? `<li style="margin-bottom:4px">Review and improve source material for low-confidence topics</li>` : ""}
    ${data.answerRate < 80 ? `<li style="margin-bottom:4px">Answer rate is below 80% — consider expanding the document library</li>` : ""}
    ${data.satisfactionPercent < 70 ? `<li style="margin-bottom:4px">Student satisfaction is below 70% — review negative feedback</li>` : ""}
    <li style="margin-bottom:4px">Review cluster labels and merge duplicates if needed</li>
  </ul>
</div>
<p style="color:#999;font-size:12px;margin-top:16px;text-align:center">Sent by EG Course Q&A Platform</p>
</body></html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
