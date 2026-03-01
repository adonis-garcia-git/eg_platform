/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Stub file — overwritten by `npx convex dev`.
 * Exists only so TypeScript can resolve imports before first deployment.
 */
import {
  queryGeneric,
  mutationGeneric,
  actionGeneric,
} from "convex/server";
import type { DataModelFromSchemaDefinition } from "convex/server";
import type schema from "../schema";

type DataModel = DataModelFromSchemaDefinition<typeof schema>;

export const query = queryGeneric as any;
export const mutation = mutationGeneric as any;
export const action = actionGeneric as any;

export type { DataModel };
