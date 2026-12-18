import assert from "node:assert/strict";
import test from "node:test";
import { createUserRailController } from "../src/web/user-rail-controller.ts";

function harness() {
  const thread = {
    querySelectorAll: () => [],
  } as unknown as HTMLElement;
  const messages = {
    scrollTop: 0,
    scrollHeight: 0,
    getBoundingClientRect: () => ({ top: 0 }),
    scrollTo: () => {},
  } as unknown as HTMLElement;
  let railRefreshes = 0;
  const controller = createUserRailController({
    thread,
    messages,
    request: async () => ({
      id: "1",
      ok: true,
      data: {
        signature: "sig",
        total: 5,
        items: [
          { index: 1, text: "hello", entryId: "e1" },
          { index: 3, text: "world" },
        ],
      },
    }),
    getCurrentSessionPath: () => "/s.jsonl",
    getHistoryWindow: () => ({
      path: "/s.jsonl",
      signature: "sig",
      messages: [],
      entries: [],
      leafId: null,
      total: 5,
      start: 0,
    }),
    setHistoryWindow: () => {},
    renderWindowHistory: () => {},
    updateLoadOlderButton: () => {},
    fetchHistoryWindow: async () => null,
    getHistoryLimit: () => 120,
    isRebuildBlocked: () => false,
    cancelPendingFollow: () => {},
    suppressAutoFollow: () => {},
    refreshRail: () => {
      railRefreshes += 1;
    },
    forkEntry: () => {},
    openForkPicker: () => {},
  });
  return { controller, getRailRefreshes: () => railRefreshes };
}

test("user rail refresh loads index and exposes items for fork/jump", async () => {
  const { controller, getRailRefreshes } = harness();
  assert.equal(controller.isDomFallback(), true);
  await controller.refreshIndex();
  assert.equal(controller.isDomFallback(), false);
  assert.equal(getRailRefreshes(), 1);
  const state = controller.getState();
  assert.equal(state.total, 5);
  assert.deepEqual(state.items, [
    { index: 1, text: "hello", entryId: "e1" },
    { index: 3, text: "world" },
  ]);
  assert.equal(controller.itemAt(1)?.entryId, "e1");
  assert.equal(controller.itemAt(2), undefined);
  controller.decorateUserMessageActions();
});
