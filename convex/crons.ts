import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "clean expired semantic cache",
  { hours: 6 },
  internal.cache.cleanExpired
);

// Keeps the suggestion-card questions (and top cluster canonicals) warm per
// active course. Cheap when the cache is warm: only questions missing a
// fresh entry are re-generated (~6-12 generations per course per refresh
// after an expiry or invalidation, zero otherwise).
crons.interval(
  "pre-warm semantic cache",
  { hours: 6 },
  internal.prewarm.runAll
);

// Continuous Drive folder sync (delta polling via the Changes API).
// Off-minute on purpose — keeps the burst clear of on-the-hour crons.
crons.cron(
  "drive delta sync",
  "4,19,34,49 * * * *",
  internal.driveSync.runAll
);

crons.interval(
  "clean old rate limit entries",
  { hours: 24 },
  internal.rateLimits.cleanOldEntries
);

crons.cron(
  "nightly clustering",
  "0 2 * * *",
  internal.clustering.runClustering
);

crons.cron(
  "label clusters",
  "0 3 * * *",
  internal.clustering.labelUnlabeledClusters
);

crons.cron(
  "nightly eval suite",
  "0 4 * * *",
  internal.evalCron.runNightly
);

crons.cron(
  "daily digest",
  "0 13 * * *",
  internal.email.sendDailyDigest
);

crons.cron(
  "weekly digest",
  "0 13 * * 1",
  internal.email.sendWeeklyDigest
);

export default crons;
