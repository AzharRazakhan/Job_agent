import test from "node:test";
import assert from "node:assert/strict";
import { createGenerator, generateWithRecovery } from "./gemini-request.js";

const unavailable = () => Object.assign(new Error("overloaded"), { status: 503 });
const options = { sleep: async () => {}, warn: () => {} };

test("keeps using the successful fallback for subsequent jobs", async () => {
  const calls = [];
  const client = { models: { generateContent: async ({ model }) => {
    calls.push(model);
    if (model === "primary") throw unavailable();
    return { text: "success" };
  } } };
  const generate = createGenerator(() => client, ["primary", "fallback"], options);
  await generate({});
  await generate({});
  assert.deepEqual(calls, ["primary", "primary", "primary", "fallback", "fallback"]);
});

test("retries temporary errors before using the fallback", async () => {
  const calls = [];
  const delays = [];
  const client = { models: { generateContent: async ({ model }) => {
    calls.push(model);
    if (model === "primary") throw unavailable();
    return { text: "success" };
  } } };
  const result = await generateWithRecovery(client, {}, ["primary", "fallback"], {
    ...options, sleep: async (delay) => delays.push(delay),
  });
  assert.equal(result.text, "success");
  assert.deepEqual(calls, ["primary", "primary", "primary", "fallback"]);
  assert.equal(delays.length, 2);
  assert.ok(delays[1] > delays[0]);
});

test("does not retry authentication failures", async () => {
  let calls = 0;
  const error = Object.assign(new Error("invalid key"), { status: 403 });
  const client = { models: { generateContent: async () => { calls++; throw error; } } };
  await assert.rejects(generateWithRecovery(client, {}, ["primary", "fallback"], options), error);
  assert.equal(calls, 1);
});

test("bounds attempts when all models are unavailable", async () => {
  let calls = 0;
  const client = { models: { generateContent: async () => { calls++; throw unavailable(); } } };
  await assert.rejects(generateWithRecovery(client, {}, ["primary", "fallback"], options), /overloaded/);
  assert.equal(calls, 6);
});
