import assert from "node:assert/strict";
import test from "node:test";
import {
  createHistoryPrefetch,
  historyWindowKey,
  parseHistoryWindowResponse,
  requestHistoryWindow,
  type HistoryWindowState,
} from "../src/web/history-window.ts";

const windowData = {
  signature: "m:1",
  messages: [{ role: "user", content: "hi" }],
  entries: [],
  leafId: "l1",
  total: 3,
  start: 2,
};

test("history window parsing validates payloads and builds keys", () => {
  const parsed = parseHistoryWindowResponse("/s.jsonl", windowData);
  assert.deepEqual(parsed, { path: "/s.jsonl", ...windowData });
  assert.equal(parseHistoryWindowResponse("/s.jsonl", null), null);
  assert.equal(parseHistoryWindowResponse("/s.jsonl", { messages: [] }), null);
  assert.equal(
    historyWindowKey(parsed as HistoryWindowState),
    "/s.jsonl|m:1|2",
  );
});

test("history window request forwards limit/before and parses the response", async () => {
  const seen: unknown[] = [];
  const win = await requestHistoryWindow(
    async (req) => {
      seen.push(req);
      return { id: "1", ok: true, data: windowData };
    },
    "/s.jsonl",
    5,
    50,
  );
  assert.deepEqual(seen, [
    { type: "getHistoryWindow", path: "/s.jsonl", limit: 50, before: 5 },
  ]);
  assert.equal(win?.start, 2);
});

test("hover prefetch caches windows, skips huge/current sessions, and take consumes", async () => {
  const requested: string[] = [];
  const prefetch = createHistoryPrefetch({
    request: async (req) => {
      if (req.type === "getHistoryWindow") requested.push(req.path);
      return { id: "1", ok: true, data: windowData };
    },
    getHistoryLimit: () => 120,
    getCurrentSessionPath: () => "/current.jsonl",
    getSessions: () => [
      { path: "/big.jsonl", sizeBytes: 20 * 1024 * 1024 },
      { path: "/ok.jsonl", sizeBytes: 1000 },
    ],
    hasThreadDomCache: () => false,
  });
  await prefetch.prefetch("/current.jsonl");
  await prefetch.prefetch("/big.jsonl");
  assert.deepEqual(requested, []);

  await prefetch.prefetch("/ok.jsonl");
  assert.deepEqual(requested, ["/ok.jsonl"]);
  assert.equal(prefetch.has("/ok.jsonl"), true);
  const taken = prefetch.take("/ok.jsonl");
  assert.equal(taken?.path, "/ok.jsonl");
  assert.equal(prefetch.has("/ok.jsonl"), false);
  assert.equal(prefetch.take("/ok.jsonl"), null);
});
