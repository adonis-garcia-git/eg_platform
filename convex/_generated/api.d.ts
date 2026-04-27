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
import type * as chunks from "../chunks.js";
import type * as clustering from "../clustering.js";
import type * as clusteringHelpers from "../clusteringHelpers.js";
import type * as conversations from "../conversations.js";
import type * as courses from "../courses.js";
import type * as crons from "../crons.js";
import type * as documents from "../documents.js";
import type * as email from "../email.js";
import type * as emailHelpers from "../emailHelpers.js";
import type * as feedback from "../feedback.js";
import type * as ingest from "../ingest.js";
import type * as messages from "../messages.js";
import type * as rateLimits from "../rateLimits.js";
import type * as search from "../search.js";
import type * as seed from "../seed.js";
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
  chunks: typeof chunks;
  clustering: typeof clustering;
  clusteringHelpers: typeof clusteringHelpers;
  conversations: typeof conversations;
  courses: typeof courses;
  crons: typeof crons;
  documents: typeof documents;
  email: typeof email;
  emailHelpers: typeof emailHelpers;
  feedback: typeof feedback;
  ingest: typeof ingest;
  messages: typeof messages;
  rateLimits: typeof rateLimits;
  search: typeof search;
  seed: typeof seed;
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
