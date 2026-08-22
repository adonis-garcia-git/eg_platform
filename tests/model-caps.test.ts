import { test } from "node:test";
import assert from "node:assert/strict";
import { samplingParams, supportsTemperature } from "../lib/model-caps.ts";

// Regression: the pipeline sent `temperature: 0` unconditionally, so any
// course configured with a sampling-params-free model (e.g. claude-sonnet-5)
// failed every answer with a 400 from the Anthropic API.
test("newer models get no temperature parameter", () => {
  for (const id of [
    "claude-sonnet-5",
    "claude-opus-5",
    "claude-fable-5",
    "claude-mythos-5",
    "claude-opus-4-7",
    "claude-opus-4-8",
  ]) {
    assert.equal(supportsTemperature(id), false, id);
    assert.deepEqual(samplingParams(id), {}, id);
  }
});

test("older models keep temperature 0 for determinism", () => {
  for (const id of [
    "claude-sonnet-4-6",
    "claude-opus-4-6",
    "claude-haiku-4-5-20251001",
    "claude-haiku-4-5",
    "claude-3-5-sonnet-20241022",
  ]) {
    assert.equal(supportsTemperature(id), true, id);
    assert.deepEqual(samplingParams(id), { temperature: 0 }, id);
  }
});
