/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as analytics from "../analytics.js";
import type * as authHelpers from "../authHelpers.js";
import type * as cache from "../cache.js";
import type * as chat from "../chat.js";
import type * as chunks from "../chunks.js";
import type * as clustering from "../clustering.js";
import type * as clusteringHelpers from "../clusteringHelpers.js";
import type * as conversations from "../conversations.js";
import type * as corrections from "../corrections.js";
import type * as courses from "../courses.js";
import type * as crons from "../crons.js";
import type * as documentCategories from "../documentCategories.js";
import type * as documents from "../documents.js";
import type * as driveSync from "../driveSync.js";
import type * as driveSyncDocs from "../driveSyncDocs.js";
import type * as driveSyncState from "../driveSyncState.js";
import type * as email from "../email.js";
import type * as emailHelpers from "../emailHelpers.js";
import type * as evalCron from "../evalCron.js";
import type * as evalData from "../evalData.js";
import type * as feedback from "../feedback.js";
import type * as ingest from "../ingest.js";
import type * as messages from "../messages.js";
import type * as migrations from "../migrations.js";
import type * as playground from "../playground.js";
import type * as prewarm from "../prewarm.js";
import type * as rateLimits from "../rateLimits.js";
import type * as search from "../search.js";
import type * as seed from "../seed.js";
import type * as studentProfiles from "../studentProfiles.js";
import type * as studentWork from "../studentWork.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  analytics: typeof analytics;
  authHelpers: typeof authHelpers;
  cache: typeof cache;
  chat: typeof chat;
  chunks: typeof chunks;
  clustering: typeof clustering;
  clusteringHelpers: typeof clusteringHelpers;
  conversations: typeof conversations;
  corrections: typeof corrections;
  courses: typeof courses;
  crons: typeof crons;
  documentCategories: typeof documentCategories;
  documents: typeof documents;
  driveSync: typeof driveSync;
  driveSyncDocs: typeof driveSyncDocs;
  driveSyncState: typeof driveSyncState;
  email: typeof email;
  emailHelpers: typeof emailHelpers;
  evalCron: typeof evalCron;
  evalData: typeof evalData;
  feedback: typeof feedback;
  ingest: typeof ingest;
  messages: typeof messages;
  migrations: typeof migrations;
  playground: typeof playground;
  prewarm: typeof prewarm;
  rateLimits: typeof rateLimits;
  search: typeof search;
  seed: typeof seed;
  studentProfiles: typeof studentProfiles;
  studentWork: typeof studentWork;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
